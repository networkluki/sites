// What the page builds on. how: ran (run for this page), read, excerpt (read in part), memory.
const ROWS = [
  ["linux", "Linux 6.8.0 and 6.18: namespaces, overlayfs, cgroup v2, capabilities, seccomp", "kernel.org", "https://www.kernel.org/", "ran"],
  ["docker", "Docker 29.9.3 with BuildKit, containerd and runc 1.5.3, and Docker Compose 2.40.3. The facts about volumes, users, devices and firewall rules also in 26.1.4 and 20.10.24", "Docker, Open Container Initiative", "https://docs.docker.com/engine/release-notes/29/", "ran"],
  ["utillinux", "util-linux 2.39.3 (unshare, nsenter, setpriv, pivot_root; unshare also 2.40.2 and 2.41), iproute2 6.1.0, nftables 1.0.9 and iptables 1.8.10", "kernel.org, netfilter.org", "https://github.com/util-linux/util-linux", "ran"],
  ["nginx", "nginx 1.24.0, run with tighter and tighter flags", "nginx", "https://nginx.org/", "ran"],
  ["docker28", "Docker Engine 28 release notes: what machines on the same network could reach before", "Docker", "https://docs.docker.com/engine/release-notes/28/", "excerpt"],
  ["docker23", "Docker Engine 23.0 release notes: BuildKit becomes the standard, volume prune leaves named volumes, relative folders after -v", "Docker", "https://docs.docker.com/engine/release-notes/23.0/", "excerpt"],
  ["util239", "util-linux 2.39 release notes, and unshare(1) in 2.38, 2.39 and 2.41", "kernel.org", "https://www.kernel.org/pub/linux/utils/util-linux/v2.39/v2.39-ReleaseNotes", "excerpt"],
  ["debian", "The versions of docker.io and util-linux in Debian 12 and 13", "Debian", "https://packages.debian.org/docker.io", "excerpt"],
  ["packetfilter", "Packet filtering and firewalls", "Docker", "https://docs.docker.com/engine/network/packet-filtering-firewalls/", "read"],
  ["fwiptables", "Docker with iptables", "Docker", "https://docs.docker.com/engine/network/firewall-iptables/", "read"],
  ["fwnftables", "Docker with nftables", "Docker", "https://docs.docker.com/engine/network/firewall-nftables/", "read"],
  ["publishing", "Port publishing and mapping", "Docker", "https://docs.docker.com/engine/network/port-publishing/", "read"],
  ["dockersec", "Docker Engine security", "Docker", "https://docs.docker.com/engine/security/", "read"],
  ["runref", "docker container run", "Docker", "https://docs.docker.com/reference/cli/docker/container/run/", "excerpt"],
  ["dockerseccomp", "Seccomp security profiles for Docker", "Docker", "https://docs.docker.com/engine/security/seccomp/", "excerpt"],
  ["usernsremap", "Isolate containers with a user namespace", "Docker", "https://docs.docker.com/engine/security/userns-remap/", "excerpt"],
  ["rootless", "Rootless mode", "Docker", "https://docs.docker.com/engine/security/rootless/", "excerpt"],
  ["resources", "Resource constraints", "Docker", "https://docs.docker.com/engine/containers/resource_constraints/", "excerpt"],
  ["buildcache", "Build cache invalidation", "Docker", "https://docs.docker.com/build/cache/invalidation/", "read"],
  ["buildsecrets", "Build secrets", "Docker", "https://docs.docker.com/build/building/secrets/", "excerpt"],
  ["podman", "podman-run(1), and the flag list of Podman 4.9.3", "Podman", "https://docs.podman.io/en/latest/markdown/podman-run.1.html", "excerpt"],
  ["containersconf", "containers.conf(5): the rights Podman leaves", "Containers project", "https://github.com/containers/common/blob/main/docs/containers.conf.5.md", "excerpt"],
  ["selinux", "container-selinux, the SELinux policy for containers: which types nothing holds back", "Containers project", "https://github.com/containers/container-selinux/blob/main/container.te", "excerpt"],
  ["namespaces", "namespaces(7)", "Linux man-pages", "https://man7.org/linux/man-pages/man7/namespaces.7.html", "excerpt"],
  ["pidns", "pid_namespaces(7)", "Linux man-pages", "https://man7.org/linux/man-pages/man7/pid_namespaces.7.html", "excerpt"],
  ["capabilities", "capabilities(7)", "Linux man-pages", "https://man7.org/linux/man-pages/man7/capabilities.7.html", "excerpt"],
  ["overlayfs", "Overlay Filesystem", "The Linux kernel documentation", "https://docs.kernel.org/filesystems/overlayfs.html", "excerpt"],
  ["cgroups", "Control Group v2", "The Linux kernel documentation", "https://docs.kernel.org/admin-guide/cgroup-v2.html", "excerpt"],
  ["ociimage", "Image Format Specification: manifest, configuration and layers", "Open Container Initiative", "https://github.com/opencontainers/image-spec/blob/main/layer.md", "excerpt"],
  ["gvisor", "What is gVisor? and Security Model", "gVisor", "https://gvisor.dev/docs/architecture_guide/security/", "excerpt"],
];
export const HOW = Object.freeze(["ran", "read", "excerpt", "memory"]);
export const SOURCES = Object.freeze(ROWS.map(([id, title, publisher, url, how]) => Object.freeze({ id, title, publisher, url, how })));
export const getSource = (id) => SOURCES.find((source) => source.id === id) ?? null;
export function isSafeUrl(url) {
  try {
    const { protocol, username, password } = new URL(url);
    return protocol === "https:" && !username && !password;
  } catch {
    return false;
  }
}
