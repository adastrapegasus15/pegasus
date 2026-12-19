import glob, os, sys
from rembg import remove, new_session
from PIL import Image
src, out = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True)
s = new_session("isnet-general-use")
for f in sorted(glob.glob(src+'/*.webp')):
    im = Image.open(f).convert('RGB')
    r = remove(im, session=s, post_process_mask=True)
    r.save(os.path.join(out, os.path.basename(f)), 'WEBP', quality=84, method=6)
    print(os.path.basename(f))
