# py gif_frames.py <clip.gif|mp4> <outdir> [step] -> numbered frames f000.png... and sheet.png. For a user's own reference GIF.
import sys,os
from PIL import Image,ImageDraw,ImageSequence
src,out=sys.argv[1],sys.argv[2]; step=int(sys.argv[3]) if len(sys.argv)>3 else 1; os.makedirs(out,exist_ok=True)
if src.lower().endswith(('.mp4','.mov','.webm')):
    import subprocess; subprocess.run(['ffmpeg','-v','error','-i',src,out+'/f%03d.png'],check=True); frames=[Image.open(f'{out}/{f}').convert('RGB') for f in sorted(os.listdir(out)) if f.startswith('f')]; ms=33
else:
    im=Image.open(src); ms=im.info.get('duration',33); frames=[f.convert('RGB') for f in ImageSequence.Iterator(im)]
    for i,f in enumerate(frames): f.save(f'{out}/f{i:03d}.png')
pick=list(range(0,len(frames),step)); k=min(1,330/frames[0].width); w,h=int(frames[0].width*k),int(frames[0].height*k)
S=Image.new('RGB',(w*6,h*((len(pick)+5)//6)),(255,255,255))
for j,i in enumerate(pick):
    c=frames[i].resize((w,h)); ImageDraw.Draw(c).text((4,h-12),str(i),fill=(255,0,0)); S.paste(c,((j%6)*w,(j//6)*h))
S.save(out+'/sheet.png'); print(len(frames),'frames at',ms,'ms ->',out+'/sheet.png')
