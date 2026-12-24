// usage: act <dir> <name> <type> <ready> <stop> <fails> <failafter>   (milliseconds)
#define _GNU_SOURCE
#include <errno.h>
#include <stddef.h>
#include <poll.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/signalfd.h>
#include <sys/socket.h>
#include <sys/un.h>
#include <time.h>
#include <unistd.h>
static long now(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1000L + t.tv_nsec / 1000000L; }
static void tell(const char *text) {
  const char *path = getenv("NOTIFY_SOCKET"); if (!path) return;
  int fd = socket(AF_UNIX, SOCK_DGRAM | SOCK_CLOEXEC, 0); struct sockaddr_un a = { .sun_family = AF_UNIX };
  strncpy(a.sun_path, path, sizeof a.sun_path - 1); socklen_t n = offsetof(struct sockaddr_un, sun_path) + strlen(path); if (path[0] == '@') a.sun_path[0] = 0;
  sendto(fd, text, strlen(text), 0, (struct sockaddr *) &a, n); close(fd);
}
int main(int argc, char **argv) {
  if (argc < 8) return 9;
  const char *type = argv[3]; long ready = atol(argv[4]), stop = atol(argv[5]), after = atol(argv[7]); int fails = atoi(argv[6]);
  char path[4096]; int count = 0; FILE *f;
  sigset_t set; sigemptyset(&set); sigaddset(&set, SIGTERM); sigaddset(&set, SIGUSR1); sigaddset(&set, SIGUSR2); sigaddset(&set, SIGHUP); sigprocmask(SIG_BLOCK, &set, NULL);
  int fd = signalfd(-1, &set, SFD_CLOEXEC);
  snprintf(path, sizeof path, "%s/%s.count", argv[1], argv[2]);
  if ((f = fopen(path, "r"))) { if (fscanf(f, "%d", &count) != 1) count = 0; fclose(f); }
  count++; f = fopen(path, "w"); fprintf(f, "%d", count); fclose(f);
  snprintf(path, sizeof path, "%s/%s.pid", argv[1], argv[2]); f = fopen(path, "w"); fprintf(f, "%d", getpid()); fclose(f);
  long start = now(), fail_at = count <= fails ? start + after : -1, ready_at = strcmp(type, "simple") ? start + ready : -1, stop_at = -1, ping = -1, step = 0;
  if (!strcmp(type, "oneshot") && fail_at >= 0) ready_at = -1;
  if (getenv("WATCHDOG_USEC")) step = atol(getenv("WATCHDOG_USEC")) / 2000;
  if (step && !strcmp(type, "simple")) ping = start + step;
  for (;;) {
    long t = now(), next = -1, all[] = { fail_at, ready_at, stop_at, ping };
    if (stop_at >= 0) { if (t >= stop_at) return 0; }
    else {
      if (fail_at >= 0 && t >= fail_at) return 1;
      if (ready_at >= 0 && t >= ready_at) { ready_at = -1; if (!strcmp(type, "oneshot")) return 0; tell("READY=1"); if (step) ping = t + step; continue; }
      if (ping >= 0 && t >= ping) { tell("WATCHDOG=1"); ping += step; continue; }
    }
    for (int i = 0; i < 4; i++) if (all[i] >= 0 && (stop_at < 0 || i == 2) && (next < 0 || all[i] < next)) next = all[i];
    struct pollfd p = { fd, POLLIN, 0 };
    if (poll(&p, 1, next < 0 ? -1 : (int) (next > t ? next - t : 0)) > 0) {
      struct signalfd_siginfo s; if (read(fd, &s, sizeof s) != sizeof s) return 8;
      if (s.ssi_signo == SIGTERM && stop_at < 0) stop_at = now() + stop;
      if (s.ssi_signo == SIGUSR1 && stop_at < 0) return 1;
      if (s.ssi_signo == SIGUSR2 && stop_at < 0) return 0;
      if (s.ssi_signo == SIGHUP) { ping = -1; step = 0; }
    }
  }
}
