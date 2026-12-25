import numpy as np


def shore(directions):
    inland = np.clip(.5-directions[..., 0]*1.1, 0, 1)[..., None]
    return np.array([.31, .27, .20])*inland+np.array([.075, .095, .095])*(1-inland)


# World azimuth and altitude match decks/coast/direct.blood. `u` is the sun's column
# in the source. Balance and exposure are camera settings, applied to all light
# alike. Thin cloud was in front of both suns, so restore some of their power.
SKIES = {
    "day": dict(ground=shore, azimuth=-2.48, altitude=.8376, u=.5947, exposure=.98, sun=3.2, balance=(.955, 1.03, 1.0), neutral=1.02, cloud=1.1),
    "dusk": dict(ground=shore, azimuth=1.22, altitude=.135, u=.59985, exposure=.37, sun=15.0, balance=(1.10, 1, .87), warmth=(1.0, .65, .36), neutral=.9, cloud=0),
}
