#!/usr/bin/env bash
set -euo pipefail
umask 077
here=$(cd -- "$(dirname -- "$0")" && pwd)
source=$(cd -- "$here/../../.." && pwd)
head=c82536056181fb86528675fc2e65e065f6551e81
image=sha256:d749cff259216c79bc22f77d1f1cbbe8a4673cfa22d9ad810fa4119b03e183e1
[[ ${1:-} == --execute-isolated-fixture ]] || { echo 'No launch: explicit fixture execution argument required'; exit 2; }
# Fail closed on ambient Docker endpoint/config/TLS overrides. Never contact a remote daemon.
for variable in DOCKER_HOST DOCKER_CONTEXT DOCKER_CONFIG DOCKER_TLS DOCKER_TLS_VERIFY DOCKER_CERT_PATH DOCKER_API_VERSION DOCKER_CUSTOM_HEADERS; do
 [[ -z ${!variable:-} ]] || { echo 'No launch: ambient Docker override is unsupported'; exit 2; }
done
socket=/run/docker.sock; endpoint=unix:///run/docker.sock
[[ -S $socket && ! -L $socket && $(realpath -e -- "$socket") == "$socket" ]] || { echo 'No launch: verified local Unix Docker socket required'; exit 2; }
read -r socket_uid socket_mode < <(stat -c '%u %a' -- "$socket")
[[ $socket_uid == 0 && $socket_mode =~ ^[0-7]{3,4}$ ]] && (( (8#$socket_mode & 0002) == 0 )) || { echo 'No launch: untrusted Docker socket ownership/mode'; exit 2; }
socket_identity=$(stat -c '%d:%i:%u:%a' -- "$socket")
docker_cli=$(command -v docker)
[[ $docker_cli == /* ]] || { echo 'No launch: expected local Docker executable'; exit 2; }
docker_cli=$(realpath -e -- "$docker_cli")
[[ -f $docker_cli && -x $docker_cli ]] || { echo 'No launch: expected local Docker executable'; exit 2; }
read -r cli_uid cli_mode < <(stat -c '%u %a' -- "$docker_cli")
[[ $cli_uid == 0 && $cli_mode =~ ^[0-7]{3,4}$ ]] && (( (8#$cli_mode & 0022) == 0 )) || { echo 'No launch: untrusted Docker executable ownership/mode'; exit 2; }
# This is a client-local context metadata command, not a daemon request. Refuse non-default context.
[[ $("$docker_cli" context show) == default ]] || { echo 'No launch: non-default Docker context'; exit 2; }
docker_local(){
 [[ -S $socket && ! -L $socket && $(realpath -e -- "$socket") == "$socket" && $(stat -c '%d:%i:%u:%a' -- "$socket") == "$socket_identity" ]] || { echo 'Local Docker socket identity changed; refusing daemon access' >&2; return 2; }
 "$docker_cli" --host "$endpoint" "$@"
}
# Fixture-only descendants may reproduce the original source; bind every loaded file.
git -C "$source" merge-base --is-ancestor "$head" HEAD
[[ -z $(git -C "$source" status --short) ]]
(cd "$source" && sha256sum -c <<'SOURCE_SHA256'
0b6cbb5e73b69905d0237f6e11f070a5ea6d213273e6394fdbb83d0b304e4365  wp/wp-content/themes/babykangaroo/src/classes/Autoloader.php
088efe6bb89f7fb74175a180fca53368cca5daf9634827427fb8fe20b0147c09  wp/wp-content/themes/babykangaroo/src/modules/Homepage/WordPressVariantMediaMetadataSource.php
e064c98fada20bf330d02df924cd19df356a363952cb3b7bd19471b0b8770a9d  wp/wp-content/themes/babykangaroo/src/modules/Homepage/VariantMediaSourceSnapshot.php
a49014dc5efc9d4457f8f510fc28ca984dd905b454e094490af65710f6f74670  wp/wp-content/themes/babykangaroo/src/modules/Homepage/VariantMediaMetadataSource.php
6d216fcb3198a820f34cd5330fd983fb60007256d1ff9aa8885d14efdb00611a  wp/wp-content/themes/babykangaroo/src/modules/Homepage/VariantExtraQuarantine.php
9f6d25698b5e4a95ae71bddf1da9d4144df86ab36afd3050cdc2cd35c811b7cd  wp/wp-content/themes/babykangaroo/src/modules/Homepage/DedicatedMediaPdoSession.php
SOURCE_SHA256
)
[[ $(docker_local image inspect "$image" --format '{{.Id}}') == "$image" ]]
root=$(mktemp -d /tmp/bk227-XXXXXXXX); chmod 700 "$root"
name=bk227-mysql-${root##*-}; cid=''
cleanup(){
 local rc=$? remaining='' owned=''
 trap - EXIT
 # A cidfile covers a partial launch that failed before docker printed the ID.
 if [[ -z $cid && -f $root/container.cid && ! -L $root/container.cid ]]; then cid=$(cat "$root/container.cid"); fi
 if [[ -n $cid ]]; then
   [[ $cid =~ ^[a-f0-9]{64}$ ]] || { echo 'Unknown fixture container ID; no cleanup attempted'; exit 5; }
   remaining=$(docker_local ps -a --no-trunc --filter "id=$cid" --format '{{.ID}}') || { echo 'Cannot verify container state'; exit 5; }
   if [[ -n $remaining ]]; then
     [[ $remaining == "$cid" ]] || { echo 'Unexpected container identity'; exit 5; }
     owned=$(docker_local inspect --format '{{.Name}} {{.Image}} {{.HostConfig.NetworkMode}}' "$cid") || { echo 'Cannot prove fixture identity'; exit 5; }
     [[ $owned == "/$name $image none" ]] || { echo 'Fixture identity mismatch; no stop'; exit 5; }
     docker_local stop --time 5 "$cid" >/dev/null 2>&1 || true
   fi
   remaining=$(docker_local ps -a --no-trunc --filter "id=$cid" --format '{{.ID}}') || { echo 'Cannot verify cleanup'; exit 5; }
   [[ -z $remaining ]] || { echo 'Fixture container remains'; exit 5; }
   echo 'Fixture container removed'
 else
   remaining=$(docker_local ps -a --no-trunc --filter "name=^/$name$" --format '{{.ID}}') || { echo 'Cannot verify launch state'; exit 5; }
   [[ -z $remaining ]] || { echo 'Unverified launch; no stop or broad cleanup'; exit 5; }
 fi
 if [[ -f $root/container.cid && ! -L $root/container.cid ]]; then rm -- "$root/container.cid"; fi
 if [[ -d $root/socket && ! -L $root/socket ]]; then rmdir "$root/socket" 2>/dev/null || { echo 'Private socket directory remains; no broad cleanup'; exit 6; }; fi
 rmdir "$root" 2>/dev/null || { echo 'Private runtime directory remains; no broad cleanup'; exit 7; }
 exit "$rc"
}
trap cleanup EXIT
mkdir "$root/socket"; chmod 777 "$root/socket" # inaccessible to other host users through mode-0700 parent
schema=bk_media_fixture_$(openssl rand -hex 6)
# Single isolated local cached image; no pull, ports or network. Empty root password is restricted to this disposable private socket.
cid=$(docker_local run --detach --rm --pull=never --name "$name" --cidfile "$root/container.cid" --network none --memory 1250m --cpus 1 --tmpfs /var/lib/mysql:rw,size=768m --mount "type=bind,source=$root/socket,target=/socket" -e MYSQL_ALLOW_EMPTY_PASSWORD=yes "$image" --skip-networking --socket=/socket/mysql.sock)
[[ $(docker_local inspect --format '{{.HostConfig.NetworkMode}}' "$cid") == none ]]
ready=0
for (( i=0; i<90; i++ )); do
 if docker_local exec "$cid" mysql -uroot --socket=/socket/mysql.sock --batch --skip-column-names -e 'SELECT 1' >/dev/null 2>&1; then ready=1; break; fi
 sleep 1
done
[[ $ready == 1 ]] || { echo 'Synthetic MySQL did not become ready'; exit 3; }
# Entrypoint temporary server can be ready briefly; wait for the actual server to settle.
sleep 3
uuid=$(docker_local exec "$cid" mysql -uroot --socket=/socket/mysql.sock --batch --skip-column-names -e 'SELECT @@server_uuid')
[[ $uuid =~ ^[a-f0-9-]{36}$ && -S $root/socket/mysql.sock ]]
version=$(docker_local exec "$cid" mysql -uroot --socket=/socket/mysql.sock --batch --skip-column-names -e 'SELECT VERSION()')
[[ $version == 8.4.* ]] || { echo 'Wrong isolated MySQL version'; exit 4; }
# Driver timeout is bounded on this fixture; query execution still depends on actual server behavior.
php -d mysqlnd.net_read_timeout=3 "$here/fixture.php" "$root" "$root/socket/mysql.sock" "$schema" "$uuid" "$source"
