#!/bin/sh
# Does an ordinary web server still work with tighter flags? nginx with its usual settings: a pid file in /run, logs in
# /var/log/nginx and large uploads in /var/lib/nginx. Every run reads one page and uploads 200,000 bytes.
# ONLY IN A THROWAWAY VIRTUAL MACHINE, as root, with dockerd running and a folder /data/img with a small root file system.
# Prints "N <flags><TAB><page or no><TAB><answer to the upload><TAB><state><TAB><first error>". Results: tests/nginx-runs.json.
# usage: THROWAWAY=yes nginx-run.sh <folder with an unpacked nginx package>
[ "${THROWAWAY:-}" = yes ] || { echo "This changes the machine it runs on. Set THROWAWAY=yes on one that can be thrown away." >&2; exit 2; }
set -u
N=$1; R=/data/img; mkdir -p $R/usr/sbin $R/lib/x86_64-linux-gnu $R/lib64 $R/var/log/nginx $R/var/lib/nginx $R/run $R/tmp $R/etc/nginx $R/usr/share/nginx/html
cp $N/usr/sbin/nginx $R/usr/sbin/; for l in $(ldd $N/usr/sbin/nginx | grep -oE '/[^ ]+'); do cp -L $l $R/lib/x86_64-linux-gnu/; done; cp -L /lib64/ld-linux-x86-64.so.2 $R/lib64/
cp $N/etc/nginx/mime.types $R/etc/nginx/; echo page > $R/usr/share/nginx/html/index.html; chmod 1777 $R/tmp; echo 'www-data:x:33:33::/:/bin/sh' >> $R/etc/passwd; echo 'www-data:x:33:' >> $R/etc/group
conf() { cat << C
worker_processes 1; pid $1; error_log $2; events { worker_connections 64; }
http { include /etc/nginx/mime.types; access_log $3; $4
 server { listen $5; root /usr/share/nginx/html; location /up { client_body_buffer_size 1k; client_max_body_size 5m; proxy_pass http://127.0.0.1:8099; } }
 server { listen 127.0.0.1:8099; client_max_body_size 5m; location / { return 200 "took it\n"; } } }
C
}
image() { tar -C $R -c . | docker import -c 'CMD ["nginx","-g","daemon off;"]' - $1 > /dev/null; }
{ echo 'user www-data;'; conf /run/nginx.pid /var/log/nginx/error.log /var/log/nginx/access.log "" 80; } > $R/etc/nginx/nginx.conf; image usual:1
conf /tmp/nginx.pid /dev/stderr /dev/stdout "client_body_temp_path /tmp/body; proxy_temp_path /tmp/proxy; fastcgi_temp_path /tmp/f; scgi_temp_path /tmp/s; uwsgi_temp_path /tmp/u;" 8080 > $R/etc/nginx/nginx.conf; image example/web:1.4.2
head -c 200000 /dev/zero | tr '\0' a > /tmp/body
look() { sleep 4; printf 'N %s\t%s\t%s\t%s\t%s\n' "$1" "$(curl -s -m 5 "$2/" || echo no)" "$(curl -s -m 5 -o /dev/null -w '%{http_code}' -H Expect: --data-binary @/tmp/body "$2/up")" "$(docker inspect -f '{{.State.Status}}' "$3")" "$(docker logs "$3" 2>&1 | grep -m1 emerg | sed 's/.*1#1: //')"; }
w() { id=$(docker run -d "$@" usual:1 2> /dev/null); look "$*" "http://$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' $id)" $id; docker rm -f $id > /dev/null; }
w; w --read-only; w --read-only --tmpfs /tmp --tmpfs /run; w --read-only --tmpfs /run --tmpfs /var/lib/nginx --tmpfs /var/log/nginx; w --cap-drop ALL; w --cap-drop ALL --cap-add CHOWN --cap-add SETGID --cap-add SETUID
w --user 1000:1000; w --security-opt no-new-privileges; w --pids-limit 100 --memory 256m --cpus 0.5
w --read-only --tmpfs /run --tmpfs /var/lib/nginx --tmpfs /var/log/nginx --cap-drop ALL --cap-add CHOWN --cap-add SETGID --cap-add SETUID --security-opt no-new-privileges --pids-limit 100 --memory 256m --cpus 0.5
# The careful example of the page, word for word (from standard input).
docker network create front > /dev/null; cat > /tmp/example; sh /tmp/example > /dev/null 2>&1; look example http://127.0.0.1:8080 web
