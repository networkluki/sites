/* LD_PRELOAD shim for the crash recordings: keeps a second copy of a directory that holds only what
 * has been made durable. Whenever a file is synced (fsync, fdatasync) its whole content is copied to
 * the same place under SHADOW; when a directory is synced, names that are gone are removed there.
 * What the program has written but not synced is therefore missing from the copy: the disk as the
 * unluckiest power cut would leave it. Test use only.
 *   cc -shared -fPIC -O2 -o durable.so durable.c -ldl
 *   DURABLE_FROM=/data DURABLE_TO=/shadow LD_PRELOAD=durable.so postgres …                      */
#define _GNU_SOURCE
#include <dirent.h>
#include <dlfcn.h>
#include <fcntl.h>
#include <limits.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/file.h>
#include <sys/sendfile.h>
#include <sys/stat.h>
#include <unistd.h>

static int (*real_fsync)(int);
static int (*real_fdatasync)(int);

static void shadow(int fd) {
  const char *from = getenv("DURABLE_FROM"), *to = getenv("DURABLE_TO");
  char link[64], path[PATH_MAX], target[PATH_MAX + 8], temp[PATH_MAX + 32];
  struct stat st;
  if (!from || !to) return;
  snprintf(link, sizeof link, "/proc/self/fd/%d", fd);
  ssize_t n = readlink(link, path, sizeof path - 1);
  if (n <= 0) return;
  path[n] = 0;
  size_t len = strlen(from);
  if (strncmp(path, from, len) != 0 || fstat(fd, &st) != 0) return;
  snprintf(target, sizeof target, "%s%s", to, path + len);
  if (S_ISDIR(st.st_mode)) {
    mkdir(target, 0700);
    DIR *d = opendir(target);
    for (struct dirent *e; d && (e = readdir(d));) {
      char a[PATH_MAX + 300], b[PATH_MAX + 300];
      if (e->d_type != DT_REG) continue;
      snprintf(a, sizeof a, "%s/%s", path, e->d_name);
      snprintf(b, sizeof b, "%s/%s", target, e->d_name);
      if (access(a, F_OK) != 0) unlink(b);
    }
    if (d) closedir(d);
    return;
  }
  int in = open(path, O_RDONLY | O_CLOEXEC);
  if (in < 0) return;
  snprintf(temp, sizeof temp, "%s.durable-%d", target, getpid());
  int out = open(temp, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0600);
  if (out >= 0) {
    off_t at = 0;
    while (at < st.st_size && sendfile(out, in, &at, st.st_size - at) > 0) {}
    close(out);
    rename(temp, target); /* a copy is there as a whole or not at all */
  }
  close(in);
}

int fsync(int fd) {
  if (!real_fsync) real_fsync = dlsym(RTLD_NEXT, "fsync");
  int r = real_fsync(fd);
  if (r == 0) shadow(fd);
  return r;
}
int fdatasync(int fd) {
  if (!real_fdatasync) real_fdatasync = dlsym(RTLD_NEXT, "fdatasync");
  int r = real_fdatasync(fd);
  if (r == 0) shadow(fd);
  return r;
}
