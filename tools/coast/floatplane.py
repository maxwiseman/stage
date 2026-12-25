"""Original 14 m high-wing floatplane. Metres, +Y up, +Z forward.

Build the mesh once when packing. The runtime draws this same indexed mesh in
the sun, reflected and camera views. Surface IDs match airframe.wgsl.
"""
import math
import numpy as np

(BODY, RED, IVORY, NAVY, RUBBER, ALUMINIUM, CHROME, GLASS, CARBON, GOLD,
 STARBOARD, PORT, WING, PONTOON, FIN) = range(15)


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-10)


def circle(n):
    angle = np.arange(n)*math.tau/n
    return np.sin(angle), np.cos(angle)


class Mesh:
    def __init__(self):
        self.points = []
        self.triangles = []
        self.base = 0

    def loft(self, rings, surface, group=0):
        """Connect closed successive cross sections with smooth normals."""
        xyz = np.asarray(rings, float)
        rows, n, _ = xyz.shape
        across = np.roll(xyz,-1,axis=1)-np.roll(xyz,1,axis=1)
        along = np.gradient(xyz,axis=0)
        normal = unit(np.cross(along,across))
        radial = xyz-xyz.mean(axis=1,keepdims=True)
        if (normal*radial).sum()<0:
            normal = -normal
        normal = np.where(np.linalg.norm(normal,axis=2,keepdims=True)<0.1,unit(radial),normal)
        data = np.empty((rows,n,8),dtype="<f4")
        data[:,:,:3], data[:,:,3] = xyz,surface
        data[:,:,4:7], data[:,:,7] = normal,group
        i = np.arange(rows*n,dtype="<u4").reshape(rows,n)[:-1]+self.base
        j = np.roll(i,-1,axis=1)
        self.triangles.append(np.stack((i,i+n,j,j,i+n,j+n),axis=-1).ravel())
        self.points.append(data.reshape(-1,8))
        self.base += rows*n

    def body(self, spec, material, x0=0, n=40):
        """z, centre height, half-width, half-height and roundness."""
        x,y = circle(n)
        def shape(a,b):
            return np.sign(a)*np.abs(a)**b
        rings = [np.stack((x0+rx*shape(x,k),cy+ry*shape(y,k),z+0*x),axis=-1)
                 for z,cy,rx,ry,k in spec]
        self.loft(rings, material)

    def tube(self, a, b, radius, material, n=8, group=0):
        a,b = np.asarray(a),np.asarray(b)
        axis = unit(b-a)
        u = unit(np.cross(axis,(0,1,0) if abs(axis[1])<.94 else (1,0,0)))
        v = np.cross(axis,u)
        x,y = circle(n)
        ring = (x[:,None]*u+y[:,None]*v)*radius
        self.loft([a+ring,b+ring],material,group)

    def ball(self, xyz, radii, material, n=16, group=0):
        x,y = circle(n)
        rings = [xyz+np.stack((x*np.cos(t),y*np.cos(t),x*0+np.sin(t)),axis=-1)*radii
                 for t in np.linspace(-1.568,1.568,10)]
        self.loft(rings,material,group)

    def foil(self, stations, material, vertical=False):
        # Continuous camber line with a rounded leading edge, and a thin,
        # closed trailing edge. Stations give span, height, leading Z, chord.
        sine,cosine = circle(48)
        t = (1.0-cosine)*.5
        rings = []
        for span,height,front,chord in stations:
            half = .72*chord*(.2969*np.sqrt(t)-.126*t-.3516*t**2+.2843*t**3-.1015*t**4)
            thickness = np.where(sine>=0,half,-half)
            camber = .078*chord*t*(1-t)
            if vertical:
                rings.append(np.stack((thickness,t*0+span,front-chord*t),axis=-1))
            else:
                rings.append(np.stack((t*0+span,height+thickness+camber,front-chord*t),axis=-1))
        self.loft(rings,material)

    def store(self, pack, first):
        verts = np.vstack(self.points)
        idx = np.concatenate(self.triangles).astype("<u4")
        assert np.isfinite(verts).all() and idx.max()<len(verts)
        assert np.max(np.abs(verts[:,0]))<=7.001
        assert np.min(verts[:,1])>-3.0
        pack.put(first, 3, 0, 0, 0, verts.tobytes())
        pack.put(first+1, 4, 0, 0, 0, idx.tobytes())


def airframe(pack):
    m = Mesh()
    m.body([
        (-6.46,-.08,.013,.03,1),(-6.35,-.08,.104,.11,1),
        (-5.96,-.106,.135,.163,.81),(-4.69,-.25,.255,.265,.87),
        (-3.04,-.48,.446,.477,.78),(-2.03,-.65,.625,.648,.69),
        (-1.35,-.723,.696,.74,.62),(-.62,-.744,.713,.806,.58),
        (.31,-.745,.713,.8,.59),(.77,-.815,.685,.71,.67),
        (1.10,-.922,.624,.565,.83),(1.37,-.932,.57,.523,1),
        (1.68,-.931,.55,.5,1)],BODY,n=64)
    # Rounded engine cowl, cooling annulus, crankcase, radial cylinders.
    m.body([(1.335,-.93,.56,.53,1),(1.36,-.93,.65,.65,1),
            (1.52,-.93,.684,.684,1),(2.21,-.93,.684,.684,1),
            (2.31,-.93,.67,.67,1),(2.355,-.93,.621,.621,1),
            (2.373,-.93,.563,.563,1),(2.355,-.93,.513,.513,1),
            (2.324,-.93,.48,.48,1)],RED,n=64)
    m.body([(2.183,-.93,.50,.50,1),(2.201,-.93,.49,.49,1),
            (2.202,-.93,.01,.01,1)],RUBBER)
    m.ball((0,-.93,2.27),(.26,.26,.25),ALUMINIUM,24)
    for i in range(9):
        a = math.tau*i/9
        x,y = math.cos(a),math.sin(a)
        m.tube((x*.22,y*.22-.93,2.206),(x*.52,y*.52-.93,2.206),.082,CARBON)
        m.tube((x*.17,y*.17-.93,2.31),(x*.435,y*.435-.93,2.31),.012,ALUMINIUM)
    m.tube((0,-.93,2.30),(0,-.93,2.561),.128,CHROME,24)
    m.ball((0,-.93,2.59),(.172,.172,.242),CHROME,24)
    m.ball((0,-.261,1.88),(.175,.105,.246),RED)
    m.ball((0,-.227,2.098),(.12,.055,.015),CARBON)
    m.tube((.38,-1.355,1.65),(.55,-1.65,1.41),.073,ALUMINIUM)

    # The swept propeller is integrated in a translucent shader.
    m.foil([(-.22,0,-4.84,1.41),(.17,0,-5.11,1.22),(.95,0,-5.55,.91),
            (1.466,0,-5.985,.64),(1.563,0,-6.1,.49),(1.605,0,-6.231,.285),
            (1.615,0,-6.37,.02)],FIN,True)
    for side in (-1,1):
        m.foil([(side*x,y,z,c) for x,y,z,c in [
            (0,.031,1.056,1.995),(.85,.035,1.056,1.995),
            (4.095,.123,1.025,1.925),(6.21,.196,.981,1.831),
            (6.627,.211,.91,1.68),(6.823,.223,.79,1.44),
            (6.938,.23,.56,.97),(6.99,.231,.31,.51),(7,.233,.065,.025)]],WING)
        m.foil([(side*x,y,z,c) for x,y,z,c in [
            (.026,-.003,-5.006,1.42),(1.1,.019,-5.20,1.176),
            (1.88,.029,-5.43,.84),(2.14,.02,-5.625,.46),(2.201,.018,-5.83,.018)]],RED)
        m.ball((side*6.91,.219,.255),(.083,.077,.123),STARBOARD if side<0 else PORT)
        m.tube((side*.58,-1.307,.476),(side*4.16,.09,.46),.042,IVORY,12)
        m.tube((side*.59,-1.29,.481),(side*3.11,.115,-.51),.022,IVORY)
        m.tube((side*2.58,-.54,.46),(side*2.58,.071,.449),.016,ALUMINIUM)
        m.tube((side*.64,-1.31,-1.36),(side*.632,-1.27,.74),.028,NAVY)
        # Chine, keel, spray rail, step and upswept bow.
        x = 1.108*side
        m.body([(-4.306,-2.173,.011,.022,.63),(-4.16,-2.185,.117,.087,.68),
                (-3.46,-2.26,.209,.136,.68),(-2.32,-2.335,.278,.218,.64),
                (-1.406,-2.375,.309,.241,.71),(-.57,-2.4,.325,.266,.66),
                (-.553,-2.465,.33,.345,.67),(.72,-2.445,.326,.322,.7),
                (1.47,-2.377,.30,.314,.68),(2.184,-2.263,.255,.266,.67),
                (2.578,-2.115,.182,.187,.8),(2.785,-2.02,.07,.111,1),
                (2.829,-1.989,.01,.01,1)],PONTOON,x0=x,n=28)
        m.tube((x+side*.313,-2.48,-.54),(x+side*.311,-2.437,1.505),.019,CARBON)
        m.tube((x+side*.301,-2.404,1.48),(x+side*.167,-2.177,2.58),.02,CARBON)
        m.tube((x,-2.2,-4.07),(x,-2.54,-4.086),.029,ALUMINIUM)
        m.ball((x,-2.481,-4.047),(.019,.156,.19),CARBON)
        for z in (-1.83,.79):
            m.tube((x,-2.183,z),(.525*side,-1.314,z*.805),.055,IVORY,12)
            m.tube((x,-2.183,z),(.456*side,-1.331,-.53),.033,ALUMINIUM)
            m.tube((x,-2.183,z),(-.52*side,-1.314,z*.805),.009,CHROME,6)
            if side==1:
                m.tube((-1.12,-2.135,z),(1.12,-2.135,z),.044,ALUMINIUM)
        for y in (-1.7,-1.905):
            m.tube((side*.991,y,.35),(side*.991,y,-.89),.025,ALUMINIUM)
        m.tube((side*.71,-1.16,.35),(side*1.088,-2.09,.35),.022,ALUMINIUM)
        m.tube((side*.71,-1.16,-.89),(side*1.088,-2.09,-.89),.022,ALUMINIUM)
        m.tube((side*.717,-.783,-.182),(side*.717,-.783,-.047),.023,CHROME)
    m.tube((0,0,-.82),(0,.59,-1.03),.014,CARBON)
    m.tube((0,.565,-1.031),(0,1.52,-6.211),.003,CARBON,5)
    m.ball((0,1.604,-6.341),(.052,.042,.088),PORT)
    m.store(pack,20)
