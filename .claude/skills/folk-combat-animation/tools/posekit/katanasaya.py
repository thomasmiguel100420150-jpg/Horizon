# the katana with its saya: what set_katana ships (blade parts on Handle, S_ parts on the Saya origin; SAYA = its rest on the Torso)
from katanamodel import * # slip, bend, CLOUD ... (the gate and the engine read them from the set's weapon module)
import katanamodel as K, sayamodel as S, saya as Y
parts=K.parts+S.parts
SAYA=[*map(float,Y.RO),*map(float,Y.RR.ravel())] # CFrame numbers: position, then the rotation row by row
