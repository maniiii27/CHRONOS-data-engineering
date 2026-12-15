#!/usr/bin/env bash
set -euo pipefail

BATCH=$(cat review/owid_batch.txt)
[[ "$BATCH" =~ ^[A-Za-z0-9_-]+$ ]]

W=$(sudo docker ps -q --filter 'label=com.docker.swarm.service.name=spark-cluster_worker')
[[ -n "$W" ]]

H=/usr/local/hadoop/bin/hdfs
D=/chronos/bronze/owid/$BATCH

sudo docker exec "$W" "$H" dfs -mkdir -p "$D/data" "$D/evidence"

put(){
 local file=$1 dest=$2 tmp=/tmp/owid_${BATCH}_$(basename "$1")
 sudo docker cp "$file" "$W:$tmp"
 sudo docker exec "$W" "$H" dfs -D dfs.replication=3 -put "$tmp" "$dest"
 local a b
 a=$(sha256sum "$file" | cut -d' ' -f1)
 b=$(sudo docker exec "$W" "$H" dfs -cat "$dest" | sha256sum | cut -d' ' -f1)
 [[ "$a" == "$b" ]]
 sudo docker exec "$W" rm -f "$tmp"
 echo "VERIFIED $dest $a"
}

put "raw/owid/$BATCH/observations.csv" "$D/data/observations.csv"
put "raw/owid/$BATCH/evidence/manifest.json" "$D/evidence/manifest.json"

# Archive HTML and screenshots locally; optional HDFS archive if disk permits.
tar -czf "review/${BATCH}_evidence.tar.gz" -C "raw/owid/$BATCH" evidence
put "review/${BATCH}_evidence.tar.gz" "$D/evidence/browser_evidence.tar.gz"

sudo docker exec "$W" "$H" fsck "$D" -files -blocks -locations
