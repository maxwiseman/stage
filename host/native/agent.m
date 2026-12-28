// A line-based Unix socket. Any process on this Mac that belongs to the same user can join: a voice
// agent, the `stage propose` command, or a test script. What the lines mean is decided in Blood.
#import "desktop.h"
#import <errno.h>
#import <fcntl.h>
#import <sys/socket.h>
#import <sys/stat.h>
#import <sys/un.h>
#import <unistd.h>

enum { MAX_PEERS = 8, MAX_LINE = 4 << 20 };
static int listener = -1;
static int peers[MAX_PEERS] = {-1, -1, -1, -1, -1, -1, -1, -1};
static int32_t names[MAX_PEERS], nextName; // what the app calls each peer, never used twice
static NSMutableData *inbox[MAX_PEERS];
static NSMutableData *outbox[MAX_PEERS];
static size_t sent[MAX_PEERS];

static bool address(struct sockaddr_un *a, const uint8_t *path, size_t n) {
    memset(a, 0, sizeof *a);
    a->sun_family = AF_UNIX;
    if (n >= sizeof a->sun_path) return false;
    memcpy(a->sun_path, path, n);
    return true;
}

int32_t sg_agent_listen(const uint8_t *path, size_t n) {
    struct sockaddr_un a;
    if (!address(&a, path, n)) return 0;
    int fd = socket(AF_UNIX, SOCK_STREAM, 0);
    unlink(a.sun_path);
    mode_t old = umask(0177); // only this user may connect
    int ok = bind(fd, (struct sockaddr *)&a, sizeof a) == 0 && listen(fd, MAX_PEERS) == 0;
    umask(old);
    if (!ok || fcntl(fd, F_SETFL, O_NONBLOCK) < 0) {
        close(fd);
        return 0;
    }
    listener = fd;
    return 1;
}

static void dropPeer(int i) {
    close(peers[i]);
    peers[i] = -1;
    inbox[i] = nil;
    outbox[i] = nil;
    sent[i] = 0;
}

void stage_disconnect(void) {
    if (listener >= 0) {
        struct sockaddr_un address = {0};
        socklen_t size = sizeof address;
        if (getsockname(listener, (struct sockaddr *)&address, &size) == 0) unlink(address.sun_path);
        close(listener);
        listener = -1;
    }
    for (int i = 0; i < MAX_PEERS; i++) if (peers[i] >= 0) dropPeer(i);
}

// Only the command-line bridge and proposal client use blocking sockets.
static bool sendAll(int fd, const uint8_t *p, size_t n) {
    while (n > 0) {
        ssize_t k = send(fd, p, n, 0);
        if (k > 0) {
            p += k;
            n -= (size_t)k;
        } else if (k == 0 || errno != EINTR) {
            return false;
        }
    }
    return true;
}

// The presenter polls on the display thread. If a reader stalls, keep
// the unsent suffix in order and try again on the next poll, without sleeping.
static void flushPeer(int i) {
    NSMutableData *data = outbox[i];
    if (!data.length) return;
    ssize_t n = send(peers[i], (const uint8_t *)data.bytes + sent[i], data.length - sent[i], 0);
    if (n < 0 && (errno == EAGAIN || errno == EINTR)) return;
    if (n <= 0) {
        dropPeer(i);
        return;
    }
    sent[i] += (size_t)n;
    if (sent[i] == data.length) {
        outbox[i] = nil;
        sent[i] = 0;
    }
}

// Sends one line to one peer, or to everyone when `to` is negative.
void sg_agent_send(int32_t to, const uint8_t *line, size_t n) {
    for (int i = 0; i < MAX_PEERS; i++) {
        if (peers[i] < 0 || (to >= 0 && to != names[i])) continue;
        if (!outbox[i]) outbox[i] = [NSMutableData new];
        if (sent[i]) {
            [outbox[i] replaceBytesInRange:NSMakeRange(0, sent[i]) withBytes:NULL length:0];
            sent[i] = 0;
        }
        if (n >= MAX_LINE - outbox[i].length) {
            dropPeer(i);
            continue;
        }
        [outbox[i] appendBytes:line length:n];
        [outbox[i] appendBytes:"\n" length:1];
        flushPeer(i);
    }
}

// Accepts new peers and returns one waiting line: its length, with `who` set to the peer. -1 when quiet.
// A new peer arrives as an empty line, so the app can greet it.
int64_t sg_agent_next(uint8_t *out, size_t cap, int32_t *who) {
    if (listener < 0) return -1;
    for (int i = 0; i < MAX_PEERS; i++)
        if (outbox[i]) flushPeer(i);
    int fd = accept(listener, NULL, NULL);
    if (fd >= 0) {
        for (int i = 0; i < MAX_PEERS; i++) {
            if (peers[i] >= 0) continue;
            int on = 1;
            if (setsockopt(fd, SOL_SOCKET, SO_NOSIGPIPE, &on, sizeof on) < 0 ||
                fcntl(fd, F_SETFL, O_NONBLOCK) < 0) break;
            peers[i] = fd;
            inbox[i] = [NSMutableData new];
            *who = names[i] = nextName++;
            return 0;
        }
        close(fd);
    }
    static uint8_t chunk[65536];
    for (int i = 0; i < MAX_PEERS; i++) {
        if (peers[i] < 0) continue;
        ssize_t k;
        bool gone = false;
        while ((k = recv(peers[i], chunk, sizeof chunk, 0)) > 0 && inbox[i].length < MAX_LINE) [inbox[i] appendBytes:chunk length:(NSUInteger)k];
        if (k == 0 || (k < 0 && errno != EAGAIN)) gone = true;
        const uint8_t *b = inbox[i].bytes;
        const uint8_t *nl = inbox[i].length ? memchr(b, '\n', inbox[i].length) : NULL;
        if (nl) {
            size_t len = (size_t)(nl - b);
            size_t take = MIN(len, cap);
            memcpy(out, b, take);
            [inbox[i] replaceBytesInRange:NSMakeRange(0, len + 1) withBytes:NULL length:0];
            *who = names[i];
            if (len == 0 || len > cap) continue;
            return (int64_t)take;
        }
        if (gone || inbox[i].length >= MAX_LINE) dropPeer(i);
    }
    return -1;
}

int32_t sg_agent_alive(int32_t who) {
    for (int i = 0; i < MAX_PEERS; i++)
        if (peers[i] >= 0 && names[i] == who) return 1;
    return 0;
}
uint32_t sg_agent_count(void) {
    uint32_t n = 0;
    for (int i = 0; i < MAX_PEERS; i++) n += peers[i] >= 0;
    return n;
}

static int joinSocket(const uint8_t *path, size_t n) {
    struct sockaddr_un a;
    if (!address(&a, path, n)) return -1;
    int fd = socket(AF_UNIX, SOCK_STREAM, 0);
    if (fd >= 0 && connect(fd, (struct sockaddr *)&a, sizeof a) == 0) return fd;
    if (fd >= 0) close(fd);
    return -1;
}

static int joinPresentation(const uint8_t *path, size_t n) {
    int fd = joinSocket(path, n);
    if (fd >= 0) return fd;
    @autoreleasepool {
        NSData *fallback = [stage_app_socket() dataUsingEncoding:NSUTF8StringEncoding];
        return fallback.length ? joinSocket(fallback.bytes, fallback.length) : -1;
    }
}

// The other end: joins a running presentation and connects it to this process's stdin and stdout.
int32_t sg_agent_bridge(const uint8_t *path, size_t n) {
    int fd = joinPresentation(path, n);
    if (fd < 0) return 1;
    dispatch_async(dispatch_get_global_queue(0, 0), ^{
        uint8_t buf[65536];
        ssize_t k;
        while ((k = read(0, buf, sizeof buf)) > 0) sendAll(fd, buf, (size_t)k);
        shutdown(fd, SHUT_WR);
    });
    uint8_t buf[65536];
    ssize_t k;
    while ((k = read(fd, buf, sizeof buf)) > 0) write(1, buf, (size_t)k);
    return 0;
}

// Sends one line and waits for the line that answers it: one containing `"id":"<id>"` and a verdict.
int32_t sg_agent_ask(const uint8_t *path, size_t n, const uint8_t *line, size_t ln, const uint8_t *id, size_t idn, uint8_t *out, size_t cap,
                     uint64_t *got) {
    @autoreleasepool {
        *got = 0;
        int fd = joinPresentation(path, n);
        if (fd < 0) return 1;
        sendAll(fd, line, ln);
        sendAll(fd, (const uint8_t *)"\n", 1);
        NSMutableData *all = [NSMutableData new];
        NSString *want = [[NSString alloc] initWithBytes:id length:idn encoding:NSUTF8StringEncoding];
        uint8_t buf[65536];
        ssize_t k;
        while ((k = read(fd, buf, sizeof buf)) > 0) {
            [all appendBytes:buf length:(NSUInteger)k];
            const uint8_t *nl;
            while ((nl = all.length ? memchr(all.bytes, '\n', all.length) : NULL)) {
                size_t len = (size_t)(nl - (const uint8_t *)all.bytes);
                NSDictionary *d = [NSJSONSerialization JSONObjectWithData:[all subdataWithRange:NSMakeRange(0, len)] options:0 error:nil];
                if ([d isKindOfClass:NSDictionary.class] && [d[@"id"] isEqual:want]) {
                    size_t take = MIN(len, cap);
                    memcpy(out, all.bytes, take);
                    *got = take;
                    close(fd);
                    return 0;
                }
                [all replaceBytesInRange:NSMakeRange(0, len + 1) withBytes:NULL length:0];
            }
        }
        close(fd);
        return 2;
    }
}
