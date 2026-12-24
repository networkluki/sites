/* Uses memory, processor time or processes on purpose, slowly and with a stop, to watch cgroup limits work.
 * use mem <MB> <step MB> | use cpu <seconds> | use forks <n>. gcc -O1 -static -o use use.c */
#include <errno.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>
int main(int c, char **v) {
  if (c < 3) return 2;
  int n = atoi(v[2]);
  if (!strcmp(v[1], "mem")) { int s = c > 3 ? atoi(v[3]) : 4; for (int m = s; m <= n; m += s) { char *p = malloc((size_t)s << 20); if (!p) { puts("malloc failed"); return 3; } memset(p, 1, (size_t)s << 20); printf("%d MB\n", m); fflush(stdout); } return 0; }
  if (!strcmp(v[1], "cpu")) { struct timespec a, b; clock_gettime(CLOCK_MONOTONIC, &a); do clock_gettime(CLOCK_MONOTONIC, &b); while (b.tv_sec - a.tv_sec + (b.tv_nsec - a.tv_nsec) / 1e9 < n); return 0; }
  if (!strcmp(v[1], "forks")) { int k = 0, e = 0; pid_t p[4096]; for (int i = 0; i < n && i < 4096; i++) { pid_t q = fork(); if (!q) { pause(); _exit(0); } if (q < 0) { e = errno; break; } p[k++] = q; } printf("started %d of %d%s%s\n", k, n, e ? ", then: " : "", e ? strerror(e) : ""); for (int i = 0; i < k; i++) { kill(p[i], SIGKILL); waitpid(p[i], 0, 0); } return e ? 1 : 0; }
  return 2;
}
