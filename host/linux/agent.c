// Local JSON-lines protocol from host/agent.blood. A slow peer must never stall a frame.
#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <poll.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/un.h>
#include <unistd.h>

enum { PEERS = 8, LIMIT = 4 << 20 };
typedef struct { int fd, id; char *in, *out; size_t read, waiting; } Peer;
static Peer peers[PEERS];
static int server = -1, serial;

static int channel(const uint8_t *path, size_t n, bool listenForPeers) {
    struct sockaddr_un addr = {.sun_family = AF_UNIX};
    if (n >= sizeof addr.sun_path) return -1;
    memcpy(addr.sun_path, path, n);
    int fd = socket(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0);
    if (fd < 0) return -1;
    if (listenForPeers) {
        struct stat st;
        if (!lstat(addr.sun_path, &st) && S_ISSOCK(st.st_mode) && st.st_uid == geteuid()) unlink(addr.sun_path);
        mode_t old = umask(0177);
        int ok = !bind(fd, (struct sockaddr *)&addr, sizeof addr) && !listen(fd, PEERS);
        umask(old);
        if (ok && !fcntl(fd, F_SETFL, O_NONBLOCK)) return fd;
    } else if (!connect(fd, (struct sockaddr *)&addr, sizeof addr)) return fd;
    close(fd);
    return -1;
}

int32_t sg_agent_listen(const uint8_t *path, size_t n) {
    server = channel(path, n, true);
    return server >= 0;
}

static void drop(Peer *p) {
    close(p->fd);
    free(p->in);
    free(p->out);
    *p = (Peer){0};
}

static void flush(Peer *p) {
    if (!p->waiting) return;
    ssize_t k = send(p->fd, p->out, p->waiting, MSG_NOSIGNAL);
    if (k > 0) {
        p->waiting -= k;
        memmove(p->out, p->out + k, p->waiting);
    } else if (!k || (errno != EAGAIN && errno != EINTR)) drop(p);
}

void sg_agent_send(int32_t to, const uint8_t *line, size_t n) {
    for (int i = 0; i < PEERS; i++) {
        Peer *p = peers + i;
        if (!p->id || (to >= 0 && to != p->id)) continue;
        if (n >= LIMIT - p->waiting) { drop(p); continue; }
        memcpy(p->out + p->waiting, line, n);
        p->waiting += n;
        p->out[p->waiting++] = '\n';
        flush(p);
    }
}

int64_t sg_agent_next(uint8_t *out, size_t cap, int32_t *who) {
    if (server < 0) return -1;
    int fd = accept4(server, NULL, NULL, SOCK_CLOEXEC | SOCK_NONBLOCK);
    if (fd >= 0) {
        for (int i = 0; i < PEERS; i++) if (!peers[i].id) {
            peers[i] = (Peer){.fd = fd, .id = ++serial, .in = malloc(LIMIT), .out = malloc(LIMIT)};
            *who = serial;
            return 0;
        }
        close(fd);
    }
    for (int i = 0; i < PEERS; i++) {
        Peer *p = peers + i;
        flush(p);
        if (!p->id) continue;
        ssize_t k = recv(p->fd, p->in + p->read, LIMIT - p->read, 0);
        if (k > 0) p->read += k;
        const char *nl = memchr(p->in, '\n', p->read);
        if (nl) {
            size_t n = nl - p->in;
            if (n > cap) { drop(p); continue; }
            memcpy(out, p->in, n);
            p->read -= n + 1;
            memmove(p->in, nl + 1, p->read);
            *who = p->id;
            if (n) return n;
        } else if (p->read == LIMIT || !k || (k < 0 && errno != EAGAIN && errno != EINTR)) drop(p);
    }
    return -1;
}

int32_t sg_agent_alive(int32_t who) {
    for (int i = 0; i < PEERS; i++) if (peers[i].id && peers[i].id == who) return 1;
    return 0;
}
uint32_t sg_agent_count(void) {
    unsigned n = 0;
    for (int i = 0; i < PEERS; i++) n += !!peers[i].id;
    return n;
}

static bool send_all(int fd, const uint8_t *b, size_t n) {
    while (n) {
        ssize_t k = fd == STDOUT_FILENO ? write(fd, b, n) : send(fd, b, n, MSG_NOSIGNAL);
        if (k < 0 && errno == EINTR) continue;
        if (k <= 0) return false;
        b += k;
        n -= k;
    }
    return true;
}

int32_t sg_agent_bridge(const uint8_t *path, size_t n) {
    int fd = channel(path, n, false);
    if (fd < 0) return 1;
    struct pollfd sockets[] = {{0, POLLIN, 0}, {fd, POLLIN, 0}};
    uint8_t b[65536];
    while (poll(sockets, 2, -1) >= 0 || errno == EINTR) {
        if (sockets[0].revents) {
            ssize_t k = read(0, b, sizeof b);
            if (k <= 0) { sockets[0].fd = -1; shutdown(fd, SHUT_WR); }
            else if (!send_all(fd, b, k)) break;
        }
        if (sockets[1].revents) {
            ssize_t k = read(fd, b, sizeof b);
            if (k <= 0 || !send_all(1, b, k)) break;
        }
    }
    close(fd);
    return 0;
}

// The presenter's verdict and verdict_log have a fixed prefix, then an alphanumeric/dash ID.
int32_t sg_agent_ask(const uint8_t *path, size_t n, const uint8_t *line, size_t ln, const uint8_t *id, size_t idn,
                     uint8_t *out, size_t cap, uint64_t *got) {
    *got = 0;
    int fd = channel(path, n, false);
    if (fd < 0) return 1;
    if (send_all(fd, line, ln) && send_all(fd, (const uint8_t *)"\n", 1)) {
        FILE *input = fdopen(fd, "r");
        if (input) {
            char *s = NULL;
            size_t size = 0;
            ssize_t len;
            while ((len = getline(&s, &size, input)) > 0) {
                const char *field = strstr(s, "\",\"id\":\"");
                if (!field || (size_t)(s + len - field) < idn + 9) continue;
                if (memcmp(field + 8, id, idn) || field[8 + idn] != '"') continue;
                *got = (size_t)(len - 1) < cap ? (size_t)(len - 1) : cap;
                memcpy(out, s, *got);
                break;
            }
            free(s);
            fclose(input);
            return *got ? 0 : 2;
        }
    }
    close(fd);
    return 2;
}
