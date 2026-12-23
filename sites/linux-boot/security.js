// The security of the boot chain: which protections stop which attack. A simplified model that says
// only what each protection is built for; a real system has more parts and more holes.
const T = (en, sv) => Object.freeze({ en, sv });

export const DEFENCES = Object.freeze([
  { id: "fwpw", src: ["uefi"], name: T("Firmware password", "Firmwarelösenord"), what: T("Asks for a password before the settings or the boot order can be changed.", "Kräver lösenord innan inställningar eller startordning kan ändras."), not: T("It does not protect the disk: put it in another computer and it can be read.", "Det skyddar inte disken: i en annan dator går den att läsa.") },
  { id: "sb", src: ["uefi", "debian-sb"], name: T("Secure Boot", "Secure Boot"), what: T("The firmware starts only programs signed with a trusted key, and each program checks the next one.", "Firmware startar bara program som är signerade med en betrodd nyckel, och varje program kontrollerar nästa."), not: T("It keeps nothing secret, and other signed systems may start too. A separate initramfs is usually not checked.", "Det håller inget hemligt, och andra signerade system får också starta. En separat initramfs kontrolleras oftast inte.") },
  { id: "uki", src: ["uki", "stub"], name: T("Signed UKI", "Signerad UKI"), what: T("Kernel, initramfs and command line in one signed file, so that Secure Boot covers them all.", "Kärna, initramfs och kommandorad i en enda signerad fil, så att Secure Boot omfattar alla."), not: T("Without Secure Boot nobody checks the signature.", "Utan Secure Boot kontrollerar ingen signaturen.") },
  { id: "grubpw", src: ["grub-auth", "grub-mkpasswd"], name: T("GRUB password", "GRUB-lösenord"), what: T("Only those who know it can edit menu entries or use GRUB's command line.", "Bara den som kan det får ändra i menyn eller använda GRUB:s kommandorad."), not: T("It does not stop another boot medium, and /boot can be changed from outside.", "Det stoppar inte ett annat startmedium, och /boot kan ändras utifrån.") },
  { id: "luks", src: ["cryptsetup"], name: T("Disk encryption (LUKS)", "Diskkryptering (LUKS)"), what: T("Without the key the contents of the partition cannot be read.", "Utan nyckeln går partitionens innehåll inte att läsa."), not: T("It protects only while the disk is locked. /boot and the EFI system partition are usually not encrypted.", "Det skyddar bara när disken är låst. /boot och EFI-systempartitionen är oftast inte krypterade.") },
  { id: "tpm", src: ["cryptenroll", "pcrs"], needs: "luks", name: T("TPM unlocks the disk by itself", "TPM låser upp disken själv"), what: T("The TPM chip keeps the disk key and gives it out only if the start was measured as expected. By default systemd-cryptenroll binds it to PCR 7, the state of Secure Boot.", "TPM-kretsen förvarar disknyckeln och lämnar ut den bara om starten mättes som väntat. Som standard binder systemd-cryptenroll den till PCR 7, läget för Secure Boot."), not: T("It is a convenience, not an extra lock: the computer unlocks for anyone who turns it on. A PIN closes that gap.", "Det är en bekvämlighet, inget extra lås: datorn låses upp för vem som än slår på den. En PIN täpper till den luckan.") },
]);
export const DEFENCE_IDS = Object.freeze(DEFENCES.map((d) => d.id));

/** A valid set: known ids, and nothing without what it needs. */
export function cleanSet(ids) {
  const wanted = DEFENCE_IDS.filter((id) => ids.includes(id));
  return wanted.filter((id) => {
    const need = DEFENCES.find((d) => d.id === id).needs;
    return !need || wanted.includes(need);
  });
}

const R = (level, en, sv) => ({ level, text: T(en, sv) });
// level: "stopped" | "part" | "open"
export const ATTACKS = Object.freeze([
  { id: "disk", name: T("The disk is stolen, or thrown away without being wiped", "Disken stjäls eller slängs utan att raderas"), judge: (on) => (on("luks")
    ? R("stopped", "The contents cannot be read without the passphrase. A key kept in the TPM stays in the computer.", "Innehållet går inte att läsa utan lösenfrasen. En nyckel i TPM blir kvar i datorn.")
    : R("open", "Everything can be read in another computer. Passwords and signatures in the boot chain make no difference.", "Allt går att läsa i en annan dator. Lösenord och signaturer i startkedjan gör ingen skillnad.")) },
  { id: "machine", name: T("The whole computer is stolen while it is off", "Hela datorn stjäls när den är avstängd"), judge: (on) => (!on("luks")
    ? R("open", "The disk can be taken out and read.", "Disken kan plockas ut och läsas.")
    : on("tpm")
      ? R("part", "The computer unlocks its disk by itself. The thief gets to the login prompt and can attack the running system from there. Use a TPM PIN.", "Datorn låser upp disken själv. Tjuven kommer till inloggningen och kan angripa systemet som kör därifrån. Använd en TPM-PIN.")
      : R("stopped", "The passphrase is needed at each start.", "Lösenfrasen behövs vid varje start.")) },
  { id: "menu", name: T("Someone at the keyboard adds init=/bin/sh in the boot menu", "Någon vid tangentbordet lägger till init=/bin/sh i startmenyn"), judge: (on) => {
    if (on("uki") && on("sb")) return R("stopped", "With Secure Boot on, the command line inside a UKI cannot be replaced.", "Med Secure Boot på går kommandoraden i en UKI inte att byta ut.");
    if (on("grubpw")) return R("stopped", "The menu cannot be edited without the password.", "Menyn går inte att ändra utan lösenordet.");
    if (on("luks") && !on("tpm")) return R("part", "The disk still asks for its passphrase. Whoever knows it gets a root shell.", "Disken frågar ändå efter sin lösenfras. Den som kan den får ett root-skal.");
    return on("tpm")
      ? R("open", "The TPM unlocks the disk, because PCR 7 does not contain the command line, and the person gets a root shell. The worst combination in this table.", "TPM låser upp disken, eftersom PCR 7 inte innehåller kommandoraden, och personen får ett root-skal. Den sämsta kombinationen i tabellen.")
      : R("open", "A root shell without a password. Secure Boot does not check the command line.", "Ett root-skal utan lösenord. Secure Boot kontrollerar inte kommandoraden.");
  } },
  { id: "usb", name: T("Someone starts the computer from a USB stick", "Någon startar datorn från en USB-sticka"), judge: (on) => {
    if (on("tpm") && !on("sb")) return R("open", "With Secure Boot off, PCR 7 looks the same whatever is started, so the TPM can give the disk key to the other system too.", "Med Secure Boot av ser PCR 7 likadan ut vad som än startas, så TPM kan lämna ut disknyckeln även till det andra systemet.");
    if (on("tpm")) return R("part", "A system signed by someone else changes PCR 7, and the TPM keeps the key. One signed with the same keys may get the same value. A PIN closes that gap.", "Ett system som någon annan har signerat ändrar PCR 7, och TPM behåller nyckeln. Ett som är signerat med samma nycklar kan få samma värde. En PIN täpper till den luckan.");
    if (on("luks")) return R("part", "The encrypted files cannot be read. Unencrypted parts such as /boot can still be changed.", "De krypterade filerna går inte att läsa. Okrypterade delar som /boot går ändå att ändra.");
    if (on("fwpw")) return R("part", "The boot order cannot be changed, but the disk can be moved to another computer.", "Startordningen går inte att ändra, men disken kan flyttas till en annan dator.");
    return R("open", "Everything on the disk can be read and changed. With Secure Boot on, any signed live system will do.", "Allt på disken går att läsa och ändra. Med Secure Boot på räcker vilket signerat live-system som helst.");
  } },
  { id: "kernel", name: T("The kernel or the boot loader is replaced on the disk", "Kärnan eller starthanteraren byts ut på disken"), judge: (on) => (on("sb")
    ? R("stopped", "A file without a trusted signature is not started.", "En fil utan betrodd signatur startas inte.")
    : R("open", "Nobody checks the file. It can record the disk passphrase the next time it is typed.", "Ingen kontrollerar filen. Den kan spara diskens lösenfras nästa gång den skrivs in.")) },
  { id: "initrd", name: T("The initramfs is changed while you are away", "Initramfs ändras medan du är borta"), judge: (on) => (on("sb") && on("uki")
    ? R("stopped", "The initramfs is inside the signed file.", "Initramfs ligger inuti den signerade filen.")
    : R("open", `A separate initramfs is normally not signed, so the change is not noticed.${on("tpm") ? " PCR 9 would show it, but the key is bound to PCR 7." : on("luks") ? " The next time you type the passphrase it can be recorded." : ""}`, `En separat initramfs är normalt inte signerad, så ändringen märks inte.${on("tpm") ? " PCR 9 skulle visa det, men nyckeln är bunden till PCR 7." : on("luks") ? " Nästa gång du skriver lösenfrasen kan den sparas." : ""}`)) },
  { id: "root", name: T("An intruder already has root on the running system", "En inkräktare har redan root på systemet som kör"), judge: (on) => (on("sb")
    ? R("part", `Hiding below the kernel becomes harder: unsigned kernels do not start, and lockdown can refuse unsigned modules. ${on("uki") ? "" : "The initramfs can still be changed. "}Files and services are open to root.`, `Det blir svårare att gömma sig under kärnan: osignerade kärnor startar inte, och lockdown kan neka osignerade moduler. ${on("uki") ? "" : "Initramfs går ändå att ändra. "}Filer och tjänster är öppna för root.`)
    : R("open", "Root can read the unlocked disk and replace every part of the boot chain.", "Root kan läsa den upplåsta disken och byta ut varje del av startkedjan.")) },
  { id: "old", name: T("An old, signed boot loader with a known hole is put back", "En gammal, signerad starthanterare med ett känt hål läggs tillbaka"), judge: (on) => (on("sb")
    ? R("part", "Stopped only if the list of revoked programs (dbx, SBAT) has been updated.", "Stoppas bara om listan över spärrade program (dbx, SBAT) är uppdaterad.")
    : R("open", "Without Secure Boot any loader starts, old or new.", "Utan Secure Boot startar vilken starthanterare som helst, gammal som ny.")) },
]);
export const ATTACK_IDS = Object.freeze(ATTACKS.map((a) => a.id));

/** Judges every attack against a set of protections: [{ id, level, text }]. */
export function assess(ids) {
  const set = cleanSet(ids);
  const on = (id) => set.includes(id);
  return ATTACKS.map((a) => ({ id: a.id, ...a.judge(on) }));
}

/** What the TPM measures where (UAPI group's registry and systemd-cryptenroll(1)). */
export const PCRS = Object.freeze([
  ["0", T("Firmware code", "Firmwarens kod")],
  ["4", T("Boot loader and other EFI programs that were started", "Starthanteraren och andra EFI-program som startades")],
  ["5", T("Partition table and boot loader settings", "Partitionstabellen och starthanterarens inställningar")],
  ["7", T("Secure Boot: on or off, and its keys", "Secure Boot: på eller av, och dess nycklar")],
  ["8", T("GRUB: commands and the kernel command line", "GRUB: kommandon och kärnans kommandorad")],
  ["9", T("Files that GRUB reads; every initramfs that the kernel receives", "Filer som GRUB läser; varje initramfs som kärnan får")],
  ["11", T("The parts of a UKI, and phases of the boot", "Delarna i en UKI, och faser i starten")],
  ["12", T("Command line that was added from outside, credentials", "Kommandorad som lagts till utifrån, credentials")],
  ["14", T("shim's own list of keys (MOK)", "shims egen lista över nycklar (MOK)")],
  ["15", T("Disk key and machine identity, measured by systemd", "Disknyckel och maskinidentitet, mätta av systemd")],
]);

const S = (cmd, en, sv, warn = null) => Object.freeze({ cmd, text: T(en, sv), warn });
export const HOWTO = Object.freeze([
  S("mokutil --sb-state", "Is Secure Boot on?", "Är Secure Boot på?"),
  S("cat /sys/kernel/security/lockdown", "Lockdown level of the running kernel (in square brackets).", "Lockdown-nivå i kärnan som kör (inom hakparentes)."),
  S("systemd-cryptenroll --recovery-key /dev/sda3", "Before anything with the TPM: create a recovery key and keep it away from the computer (LUKS2).", "Före allt annat med TPM: skapa en återställningsnyckel och förvara den på annat håll (LUKS2)."),
  S("systemd-cryptenroll --tpm2-device=auto --tpm2-with-pin=yes /dev/sda3", "Lets the TPM unlock the disk after a PIN. /etc/crypttab must also say tpm2-device=auto, and the initramfs must be built again.", "Låter TPM låsa upp disken efter en PIN. /etc/crypttab måste också ange tpm2-device=auto, och initramfs måste byggas om.", T("Firmware updates and changed keys can alter PCR 7. Then only the passphrase or the recovery key works.", "Firmwareuppdateringar och ändrade nycklar kan ändra PCR 7. Då fungerar bara lösenfrasen eller återställningsnyckeln.")),
  S("grub-mkpasswd-pbkdf2", "Creates the hash for a GRUB password. It goes in /etc/grub.d/40_custom as set superusers=\"admin\" and password_pbkdf2 admin followed by the hash.", "Skapar hashen till ett GRUB-lösenord. Den läggs i /etc/grub.d/40_custom som set superusers=\"admin\" och password_pbkdf2 admin följt av hashen.", T("Entries without --unrestricted then ask for the password at every boot, which stops an unattended server.", "Poster utan --unrestricted frågar då efter lösenordet vid varje start, vilket stoppar en obemannad server.")),
]);
