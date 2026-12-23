# bash rb.sh        poses + polish + gate        bash rb.sh post   only the polish stage
export PYTHONWARNINGS=ignore OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
if [ "$1" != post ]; then py katana.py $1 >build.log 2>&1 || { tail -5 build.log; exit 1; }
py -c "
import json;d=json.load(open('katana.json'));a=json.load(open('katana_v4.json'));a['clips'].update(d['clips']);json.dump(a,open('katana_raw.json','w'))"; fi
py post.py katana_raw.json katana_silk.json >post.log 2>&1 || { tail -5 post.log; exit 1; }
py strike.py katana_silk.json katana_all0.json >strike.log 2>&1 || { tail -5 strike.log; exit 1; }
py gate.py katana katana_all0.json | grep -v "^Kat"
py saya.py katana_all0.json katana_all.json # the saya = part 8, after the gate (it checks the 8 parts)
