# Git inifrån

Ett litet Git i webbläsaren som skapar samma objekt och SHA-1-nycklar som riktig git. Det är kontrollerat mot `git hash-object` och `git write-tree`.

- **Objekt:**
  - blob: `blob <längd>\0<innehåll>`
  - tree: poster i formatet `100644 <namn>\0<20 byte SHA-1>`
  - commit: `tree`, `parent`, `author`, `committer` och sedan meddelandet
- **Kommandon:** `status`, `add <fil>|.`, `commit -m "…"`, `branch [namn]`, `switch`/`checkout` (även `-c`/`-b` och commit-id), `merge` (snabbspolning eller trevägsmerge med upptäckt av konflikter), `log`, `cat-file -p` och `hash-object`.
- **Historik:** commitgrafen med brancher och HEAD.
- **Objektdatabasen:** klicka dig fram från commit till tree till blob. Sidan visar också vilka blobbar som återanvänds när en fil inte har ändrats.
- **Guidad tur:** gör commits, skapar en branch och slår ihop den med en merge.

Allt körs lokalt, och inget sparas mellan besöken.
