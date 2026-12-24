// The glossary: [id, English term, English text, Swedish term, Swedish text].
const ROWS = [
  ["bind", "bind mount", "A folder that is shown in one more place. That is how -v shows the machine's folders in a container.", "bind-montering", "En mapp som visas på ett ställe till. Så visar -v maskinens mappar i en container."],
  ["bridge", "bridge", "A virtual switch in the kernel. Docker's standard bridge is called docker0.", "brygga", "En virtuell switch i kärnan. Dockers standardbrygga heter docker0."],
  ["buildcache", "build cache", "Steps from earlier builds that can be used again as long as nothing before them has changed.", "byggcache", "Steg från tidigare byggen som kan användas igen så länge inget före dem har ändrats."],
  ["capability", "capability", "One of the 41 parts that root's power is split into.", "rättighet (capability)", "En av de 41 delar som roots makt är uppdelad i."],
  ["cgroup", "cgroup", "A group of processes with shared limits and shared accounts for memory, processor and more.", "cgroup", "En grupp processer med gemensamma gränser och gemensam räkning av minne, processor med mera."],
  ["copyup", "copy-up", "A file from the image is copied whole to the upper layer before it is changed.", "kopiering uppåt (copy-up)", "En fil från avbilden kopieras hel till det övre lagret innan den ändras."],
  ["container", "container", "A process, or a few, with walls around it.", "container", "En process, eller några, med väggar omkring sig."],
  ["conntrack", "connection tracking", "The kernel's memory of which connections are under way, and which address they had from the start.", "anslutningsspårning (conntrack)", "Kärnans minne av vilka anslutningar som pågår, och vilken adress de hade från början."],
  ["daemon", "daemon", "A program that runs in the background. Docker's is called dockerd and usually runs as root.", "demon", "Ett program som kör i bakgrunden. Dockers heter dockerd och kör oftast som root."],
  ["digest", "digest", "The SHA-256 sum that a layer or an image is named after.", "digest", "SHA-256-summan som ett lager eller en avbild får sitt namn av."],
  ["dnat", "DNAT", "Swaps the address a packet is meant for.", "DNAT", "Byter adressen som ett paket är till."],
  ["dockeruser", "DOCKER-USER", "The chain where your own iptables rules come before Docker's.", "DOCKER-USER", "Kedjan där dina egna iptables-regler kommer före Dockers."],
  ["dockerfile", "Dockerfile", "The recipe for an image, line by line.", "Dockerfile", "Receptet för en avbild, rad för rad."],
  ["forward", "forward chain", "Rules for packets that pass through the machine on their way to somebody else, such as a container.", "forward-kedja", "Regler för paket som passerar maskinen på väg till någon annan, till exempel en container."],
  ["image", "image", "A stack of read-only layers and a few settings. Containers start from it.", "avbild (image)", "En stapel skrivskyddade lager och några inställningar. Containrar startar från den."],
  ["input", "input chain", "Rules for packets that are meant for the machine itself.", "input-kedja", "Regler för paket som är till maskinen själv."],
  ["ipcns", "IPC namespace", "Shared memory and message queues of its own.", "IPC-namnrymd", "Eget delat minne och egna meddelandeköer."],
  ["kernel", "kernel", "The heart of Linux. All containers on a machine share it.", "kärna", "Linux innersta del. Alla containrar på en maskin delar den."],
  ["layer", "layer", "The changes from one step in the build, packed in a tar file.", "lager", "Ändringarna från ett steg i bygget, packade i en tar-fil."],
  ["mountns", "mount namespace", "A list of mounts of its own, and so a view of the files of its own.", "mount-namnrymd", "En egen lista över monteringar, och därmed en egen bild av filerna."],
  ["multistage", "multi-stage build", "One stage builds, and only the result is copied to the finished image.", "bygge i flera steg", "Ett steg bygger, och bara resultatet kopieras till den färdiga avbilden."],
  ["namespace", "namespace", "A wall in the kernel: the process gets its own copy of something that is usually shared.", "namnrymd (namespace)", "En vägg i kärnan: processen får en egen upplaga av något som annars delas."],
  ["netns", "network namespace", "Network cards, addresses, routes and firewall rules of its own.", "nätverksnamnrymd", "Egna nätverkskort, adresser, rutter och brandväggsregler."],
  ["nnp", "no_new_privs", "A mark on a process: no program it starts may get more rights.", "no_new_privs", "Ett märke på en process: inget program den startar får fler rättigheter."],
  ["oci", "OCI", "The shared standard for images and for how containers are started.", "OCI", "Den gemensamma standarden för avbilder och för hur containrar startas."],
  ["oom", "OOM killer", "The part of the kernel that kills a process when memory runs out.", "OOM-dödaren", "Den del av kärnan som dödar en process när minnet tar slut."],
  ["overlayfs", "overlayfs", "A file system that shows several folders on top of each other as one.", "overlayfs", "Ett filsystem som visar flera mappar ovanpå varandra som en enda."],
  ["pidns", "PID namespace", "Process numbers of its own, from 1 and up.", "PID-namnrymd", "Egna processnummer, från 1 och uppåt."],
  ["pivotroot", "pivot_root", "The system call that swaps the root folder, so that the old one can be taken away.", "pivot_root", "Systemanropet som byter rotmapp, så att den gamla kan tas bort."],
  ["privileged", "--privileged", "The flag that takes down almost every wall.", "--privileged", "Flaggan som river nästan alla väggar."],
  ["publish", "publish a port", "Let a port on the machine lead to a port in the container, with -p.", "publicera en port", "Låta en port på maskinen leda till en port i containern, med -p."],
  ["registry", "registry", "A server where images are stored and fetched.", "register", "En server där avbilder lagras och hämtas."],
  ["rootless", "rootless", "The daemon and the containers run as an ordinary user.", "rootless", "Demonen och containrarna kör som en vanlig användare."],
  ["runc", "runc", "The small program that builds the walls and starts the process. Docker calls it.", "runc", "Det lilla programmet som bygger väggarna och startar processen. Docker anropar det."],
  ["seccomp", "seccomp", "A filter for system calls, in the kernel.", "seccomp", "Ett filter för systemanrop, i kärnan."],
  ["setuid", "setuid program", "A program that runs as its owner, often root, whoever starts it.", "setuid-program", "Ett program som kör som sin ägare, ofta root, vem som än startar det."],
  ["socket", "docker.sock", "The file through which Docker is controlled.", "docker.sock", "Filen som Docker styrs genom."],
  ["syscall", "system call", "The way a program asks the kernel for something.", "systemanrop", "Så ber ett program kärnan om något."],
  ["throttle", "throttling", "The program has used its processor time and must wait for the next period.", "strypning (throttling)", "Programmet har använt sin processortid och får vänta på nästa period."],
  ["userns", "user namespace", "User numbers that are translated, so that root inside is somebody else outside.", "användarnamnrymd", "Användarnummer som översätts, så att root inuti är någon annan utanför."],
  ["utsns", "UTS namespace", "A computer name of its own.", "UTS-namnrymd", "Ett eget datornamn."],
  ["veth", "veth", "A virtual network cable with two ends.", "veth", "En virtuell nätverkskabel med två ändar."],
  ["volume", "volume", "Storage that Docker looks after. A volume with a name stays when the container is removed. One without a name goes with --rm.", "volym", "Lagring som Docker sköter. En volym med namn finns kvar när containern tas bort. En utan namn försvinner med --rm."],
  ["whiteout", "whiteout", "The mark in the upper layer that hides a deleted file.", "whiteout", "Märket i det övre lagret som gömmer en borttagen fil."],
];
export const TERMS = Object.freeze(ROWS.map(([id, enTerm, enText, svTerm, svText]) => Object.freeze({ id, en: { term: enTerm, text: enText }, sv: { term: svTerm, text: svText } })));

/** The terms that contain the search text, in alphabetical order for the language. */
export function searchTerms(query, lang) {
  const needle = String(query ?? "").trim().toLocaleLowerCase(lang).slice(0, 60);
  return TERMS.filter((term) => !needle || [term.sv.term, term.en.term, term[lang].text].some((text) => text.toLocaleLowerCase(lang).includes(needle)))
    .sort((a, b) => a[lang].term.replace(/^-+/, "").localeCompare(b[lang].term.replace(/^-+/, ""), lang));
}
