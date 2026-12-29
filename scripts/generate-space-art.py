"""Bake deterministic procedural albedo maps and dust layers. Offline only: NumPy, Pillow."""
from pathlib import Path
import numpy as np
from PIL import Image

out = Path(__file__).resolve().parents[1] / 'src' / 'assets'
rng = np.random.default_rng(7729)


def save(name, values, quality=91):
    image = Image.fromarray(np.clip(values, 0, 255).astype(np.uint8))
    image.save(out / (name + '.webp'), quality=quality, method=6)


def field(w, h, nx, ny, octaves=7, persistence=.68):
    data = np.zeros((h, w), np.float32)
    for i in range(octaves):
        grid = rng.standard_normal((ny, nx), dtype=np.float32)
        # Tile longitudes across the seam before interpolation.
        pad = np.pad(grid, ((0, 0), (1, 1)), 'wrap')
        margin = round(w / nx)
        layer = Image.fromarray(pad).resize((w+2*margin, h), Image.Resampling.BICUBIC)
        data += np.array(layer)[:, margin:margin+w] * persistence**i
        nx, ny = min(w, nx*2), min(h, ny*2)
    return (data - data.mean()) / data.std()


def palette(t, colors):
    return np.stack([np.interp(t, np.linspace(0, 1, len(channel)), channel)
                     for channel in zip(*colors)], axis=-1)


def matter():
    schemes = [
        [(8,24,72),(18,95,151),(59,173,204),(211,249,255)],
        [(59,21,113),(109,59,183),(170,130,231),(226,214,255)],
        [(67,31,73),(153,78,116),(216,139,166),(255,221,218)],
        [(90,59,148),(138,98,193),(177,147,224),(226,200,255)],
        [(4,10,62),(14,44,115),(37,93,196),(165,220,255)],
        [(94,49,42),(177,104,60),(225,160,94),(255,237,188)],
        [(98,57,196),(145,105,222),(188,152,249),(243,222,255)],
        [(31,24,48),(79,65,95),(164,148,173),(244,227,243)]]
    w, h = 512, 256
    y, x = np.mgrid[:h,:w]
    for i, colors in enumerate(schemes):
        n = field(w,h,10,6)
        cloud = field(w,h,24,12,5,.56)
        if i in (3,5):
            v = y + (1.4 if i == 3 else 3.6)*n + .8*cloud
            # Swirling elliptical storm inside the ochre belt.
            if i == 5:
                d = np.hypot((x-211)/26, (y-135)/9)
                v += 5*np.exp(-d*d)*np.sin(d*11)
            t = .54 + .116*np.sin(v*.26) + .093*np.sin(v*.64) + .037*np.sin(v*1.8) + .055*cloud
        elif i == 6:
            t = .48 + .125*cloud + .13*n + .29*np.exp(-abs(1.8*cloud+n)*3)
        else:
            t = .46 + .19*n + .067*cloud
            if i in (0,4):
                t += np.maximum(0,field(w,h,7,10,6,.55)-.5)*.28
                t += .32*np.exp(-abs(cloud+.3*n)*5)
            if i in (1,2,7):
                for _ in range(66):
                    u, v, r = rng.uniform(0,w),rng.uniform(0,h),rng.uniform(2,16)
                    dist = np.hypot((x-u+w/2)%w-w/2,y-v)/r
                    t += np.exp(-((dist-1)*8)**2)*.12 - np.exp(-(dist**5))*.17
        save('world'+str(i),palette(t,colors))
        if i==3:
            ring(palette(t,colors))


def ring(tex):
    y,x=np.mgrid[-300:300,-500:500]/245
    u=x*.944-y*.33
    v=y*.944+x*.33
    r=np.hypot(x,y)
    z=np.sqrt(np.maximum(0,1-r*r))
    radius=np.hypot(u,v/.185)
    light=np.maximum(0,-x*.60-y*.72+z*.22)
    cloud=tex[np.clip(((v+1)*127).astype(int),0,255),(np.arctan2(u,z)*95+256).astype(int)]
    tint=cloud*.48 + np.array([168,146,223])*.52
    planet=tint*(.14+light[:,:,None]) + np.maximum(0,1-z[:,:,None])**4*[90,69,127]
    planet+=np.exp(-((x+.52)**2+(y+.59)**2)*7)[:,:,None]*[48,49,60]
    mask=(radius>1.19)&(radius<2)&((v>0)|(r>=1))
    belts=np.interp(radius,[1.19,1.22,1.43,1.49,1.55,1.71,1.81,1.96,2],
                    [.22,.81,.91,.35,.66,.25,.78,.34,.99])
    belts+=.08*np.sin(76*radius)+.06*np.cos(138*radius)
    belts*=1-.54*((v<0)&(u>.68)&(u<1.62))
    planet[mask]=(belts[:,:,None]*[202,179,251])[mask]
    save('ring',np.dstack([planet,255*((r<=1)|mask)]),96)


def sky(name,w,h):
    y,x=np.mgrid[:h,:w].astype(np.float32)
    x/=w
    y/=h
    n=field(w,h,23,13,7,.74)
    m=field(w,h,58,34,6,.74)
    def wisp(d,width):
        offset=abs(d+width*(.47*n+.18*m))
        return np.exp(-offset/width)*np.clip(1+.43*m+.31*n,.02,3.4)**2
    if name=='sky':
        clouds=0
        # Off-axis starforming knots leave the orbit centre clear.
        for u,v,span,slope,strength in [(.064,.28,.115,-.86,.76),(.438,.132,.086,-.72,.39),
                                       (.853,.238,.134,.17,1.21),(.11,.855,.12,.91,.93),
                                       (.932,.794,.12,-.87,.32)]:
            clouds+=wisp(y-v-slope*(x-u),.028)*np.exp(-((x-u)/span)**2)*strength
        base=clouds[:,:,None]*[28,18,54]
        density=.045
    elif name=='halo':
        d=np.hypot((x-.48)*1.9,(y-.49)*.89)-.47
        clouds=wisp(d,.023)*.74 + wisp(y+.67*x-.71,.022)*.45
        base=clouds[:,:,None]*[35,26,63]
        density=.28
    else:
        d=y+.88*(x-.5)-.565+.018*np.cos(7*x)
        clouds=wisp(d,.024)*1.45 + wisp(d-.045,.067)*.32
        base=clouds[:,:,None]*[51,38,85]+np.maximum(clouds[:,:,None]-1,0)*[12,16,22]
        density=.44
    # Small Gaussian star profiles with faint scattering, no cross-shaped sprites.
    for _ in range(w*h//235):
        i,j=rng.integers(14,w-14),rng.integers(14,h-14)
        if rng.random()>density+.69*clouds[j,i]:
            continue
        q=rng.random()**4
        size=.32+q*.86
        Y,X=np.mgrid[-12:13,-12:13]
        d2=X*X+Y*Y
        core=np.exp(-d2/size**2)*(70+290*q)
        flare=np.exp(-d2/37)*39*q*q
        base[j-12:j+13,i-12:i+13]+=core[:,:,None]*[.9,.87,1]+flare[:,:,None]*[.58,.4,1]
    save(name,base,93)


if __name__=='__main__':
    matter()
    sky('sky',1920,832)
    sky('halo',1520,760)
    sky('milky-way',920,920)
