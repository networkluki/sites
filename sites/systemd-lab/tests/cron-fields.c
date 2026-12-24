/*
 * Reads crontab lines with cron's own code and prints what it understood.
 * Build it next to the unpacked and patched source of cron 3.0pl1:
 *   cc -w -DDEBUGGING=0 -DPOSIX -I<source> -o fields cron-fields.c <source>/{entry,env,misc,compat}.c
 * usage: fields user|system < lines
 * One answer for each line: "variable", "nothing", "error <text>", or minute hour day month weekday as lists of numbers
 * and runs, the letters m h d w for a field that counts as a star, r for @reboot, and the command.
 */
#define MAIN_PROGRAM
#include "cron.h"
#include <bitstring.h>

int change_child_path = 0;
static const char *problem;

static void complain(text) char *text; { problem = text; }

static void list(bitstr_t *bits, int from, int to) {
    const char *between = "";
    for (int value = from; value <= to; value++)
        if (bit_test(bits, value - from)) {
            int last = value;
            while (last < to && bit_test(bits, last + 1 - from)) last++;
            printf(last > value ? "%s%d-%d" : "%s%d", between, value, last);
            between = ",";
            value = last;
        }
    printf(" ");
}

int main(int argc, char *argv[]) {
    char line[4096], name[MAX_ENVSTR];
    struct passwd *user = argc > 1 && !strcmp(argv[1], "system") ? NULL : getpwuid(0);
    char **env = env_init();
    ProgramName = "fields";
    while (fgets(line, sizeof line, stdin)) {
        FILE *one = fmemopen(line, strlen(line), "r");
        int kind = load_env(name, one);
        problem = NULL;
        if (kind == ERR) puts("nothing");
        else if (kind == TRUE) puts("variable");
        else {
            entry *e = load_entry(one, complain, user, env);
            if (!e) printf("error %s\n", problem ? problem : "?");
            else {
                list(e->minute, FIRST_MINUTE, LAST_MINUTE);
                list(e->hour, FIRST_HOUR, LAST_HOUR);
                list(e->dom, FIRST_DOM, LAST_DOM);
                list(e->month, FIRST_MONTH, LAST_MONTH);
                list(e->dow, FIRST_DOW, 6);
                printf(".%s%s%s%s%s ", e->flags & MIN_STAR ? "m" : "", e->flags & HR_STAR ? "h" : "", e->flags & DOM_STAR ? "d" : "", e->flags & DOW_STAR ? "w" : "", e->flags & WHEN_REBOOT ? "r" : "");
                printf("%d %s\n", (int)e->uid, e->cmd);
                free_entry(e);
            }
        }
        fclose(one);
    }
    return 0;
}
