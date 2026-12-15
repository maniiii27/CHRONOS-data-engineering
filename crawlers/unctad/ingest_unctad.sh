#!/usr/bin/env bash
set -euo pipefail

: "${EXPORT_CSV:?set EXPORT_CSV}" "${IMPORT_CSV:?set IMPORT_CSV}"

W=$(sudo docker ps -q --filter 'label=com.docker.swarm.service.name=spark-cluster_worker')
[[ -n "$W" ]] || { echo 'Worker container absent'; exit 1; }

BATCH="mani_$(date -u +%Y%m%dT%H%M%SZ)"
DEST="/chronos/bronze/unctad/$BATCH"
HDFS=/usr/local/hadoop/bin/hdfs

sudo docker exec "$W" "$HDFS" dfs -mkdir -p "$DEST/data" "$DEST/evidence"

for f in "$EXPORT_CSV" "$IMPORT_CSV"; do
  [[ -f "$f" && "$f" != *.partial.csv ]]
  name=$(basename "$f")
  tmp="/tmp/${BATCH}_${name}"

  sudo docker cp "$f" "$W:$tmp"
  sudo docker exec "$W" "$HDFS" dfs -D dfs.replication=3 -put "$tmp" "$DEST/data/$name"

  localhash=$(sha256sum "$f" | cut -d' ' -f1)
  remotehash=$(sudo docker exec "$W" "$HDFS" dfs -cat "$DEST/data/$name" | sha256sum | cut -d' ' -f1)

  [[ "$localhash" == "$remotehash" ]] || { echo "HASH MISMATCH $name"; exit 1; }

  sudo docker exec "$W" rm -f "$tmp"
  echo "VERIFIED $name $localhash"

  meta=${f%.csv}.json
  if [[ -f "$meta" ]]; then
    tmp="/tmp/${BATCH}_$(basename "$meta")"
    sudo docker cp "$meta" "$W:$tmp"
    sudo docker exec "$W" "$HDFS" dfs -D dfs.replication=3 -put "$tmp" "$DEST/evidence/$(basename "$meta")"
    sudo docker exec "$W" rm -f "$tmp"
  fi
done

sudo docker exec "$W" "$HDFS" fsck "$DEST" -files -blocks -locations

printf '%s\n' "$BATCH" > review/batch_id.txt
echo "BRONZE COMPLETE $DEST"
