// Background Blood builds. Arguments are newline-separated, never shell input.
#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <spawn.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/wait.h>
#include <unistd.h>

int32_t sg_job_start(const uint8_t *argv, size_t n, const uint8_t *cwd, size_t cn, const uint8_t *log, size_t ln) {
    char *args = strndup((const char *)argv, n), *p = args, *av[16] = {0};
    char *dir = strndup((const char *)cwd, cn), *file = strndup((const char *)log, ln);
    for (unsigned i = 0; i < 15 && p; i++) av[i] = strsep(&p, "\n");
    posix_spawn_file_actions_t actions;
    pid_t pid;
    posix_spawn_file_actions_init(&actions);
    posix_spawn_file_actions_addchdir_np(&actions, dir);
    posix_spawn_file_actions_addopen(&actions, 1, file, O_WRONLY | O_CREAT | O_TRUNC, 0644);
    posix_spawn_file_actions_adddup2(&actions, 1, 2);
    int error = posix_spawnp(&pid, av[0], &actions, NULL, av, environ);
    posix_spawn_file_actions_destroy(&actions);
    free(args);
    free(dir);
    free(file);
    if (error) fprintf(stderr, "stage: could not start deck build: %s\n", strerror(error));
    return error ? -1 : pid;
}

static int status(int32_t pid, int mode) {
    if (pid <= 0) return 1;
    int code;
    pid_t result;
    do { result = waitpid(pid, &code, mode); } while (result < 0 && errno == EINTR);
    if (!result) return -1;
    return result > 0 && WIFEXITED(code) ? WEXITSTATUS(code) : 1;
}
int32_t sg_job_wait(int32_t pid) { return status(pid, 0); }
int32_t sg_job_poll(int32_t pid) { return status(pid, WNOHANG); }
