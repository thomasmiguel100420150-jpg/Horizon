# py moves_strip.py Name f f f ... -> strip of one move
import sys,subprocess
n=sys.argv[1]; subprocess.run(['py','swstills.py','m_'+n]+[f'{n}:{f}:0' for f in sys.argv[2:]],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
