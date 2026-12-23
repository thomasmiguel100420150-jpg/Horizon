# py doctor.py -> what is missing before the posekit can run. Also imported by render_moves.py for the Blender path.
import os,sys,glob,shutil,importlib.util
def blender():
    for p in [os.environ.get('BLENDER'),shutil.which('blender'),
              *sorted(glob.glob('C:/Program Files/Blender Foundation/*/blender.exe'),reverse=True),
              '/Applications/Blender.app/Contents/MacOS/Blender']:
        if p and os.path.exists(p): return p
    sys.exit('Blender not found: install it, or set the BLENDER environment variable to blender(.exe)')
if __name__=='__main__':
    print('python',sys.version.split()[0],'OK' if sys.version_info>=(3,9) else 'NEEDS 3.9+')
    for m,pkg in(('numpy','numpy'),('PIL','pillow'),('scipy','scipy (only some older generators)')):
        print(pkg,'OK' if importlib.util.find_spec(m) else 'MISSING: pip install '+pkg.split()[0])
    print('ffmpeg','OK' if shutil.which('ffmpeg') else 'missing (only needed to split mp4 references)')
    print('blender',blender())
