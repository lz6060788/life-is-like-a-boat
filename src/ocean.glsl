// The opaque pass gives us a real seabed. Intersect the viewing ray with the
// water plane and use the submerged distance for absorption, refraction and foam.
uniform sampler2D sceneColor;
uniform sampler2D sceneDepth;
uniform sampler2D animalColor;
uniform sampler2D animalDepth;
uniform bool hasAnimals;
uniform bool winter;
uniform sampler2D surfaceTex;
uniform float clock;
uniform mat4 rayMatrix;
uniform vec3 eye;
uniform vec2 planes;
uniform vec2 pixels;
uniform vec4 hull;
uniform vec2 sinkhole;
uniform vec3 sunkenCity;
uniform int eventKind;
uniform vec4 eventData; // centre xz, local seconds, light-adjusted envelope
uniform vec3 ghost;
uniform vec2 course;
uniform vec3 phases; // dawn, sunset, moonlight
varying vec2 vUv;

float saturate01(float x){ return clamp(x, 0., 1.); }
vec2 ghostLocal(vec2 offset) {
  return mat2(course.x,course.y,-course.y,course.x)*(offset-ghost.xy);
}

float distanceFromCamera(float z) {
  return (planes.x * planes.y) / (planes.y + (planes.x - planes.y) * z);
}

float viewDepth(vec2 uv) {
  return distanceFromCamera(texture2D(sceneDepth, uv).x);
}

vec3 readColor(vec2 uv){
  return linearToOutputTexel(texture2D(sceneColor, uv)).rgb;
}

vec2 slope(vec2 uv) { return texture2D(surfaceTex, uv).rg * 2. - 1.; }
float seaNoise(vec2 uv) { return texture2D(surfaceTex, uv).b; }
float froth(vec2 uv) { return texture2D(surfaceTex, uv).a; }
const mat2 skew = mat2(.86,.51,-.51,.86);
const mat2 twist = mat2(.67,-.74,.74,.67);

// Swimmers have real metric depths. Keep the silhouette under the surface,
// losing warm colours first, then detail, then contrast as the animal dives.
vec3 swimmers(vec3 background, vec3 ray, float limit, out float surface) {
  surface = 1.;
  float z = texture2D(animalDepth, vUv).x;
  vec4 texel = texture2D(animalColor, vUv);
  // At a multisampled silhouette, colour can be present without depth.
  // Only light in excess of the premultiplied coverage belongs to the halo.
  vec3 scattered = max(texel.rgb-vec3(texel.a),vec3(0.));
  if (z >= 1.) {
    return background + scattered * smoothstep(0.,.25,limit);
  }
  float d = -eye.y - distanceFromCamera(z) * ray.y;
  if (d > limit) return background;
  // An exposed back hides the waves and wash behind it.
  surface = 1. - texel.a * (1. - smoothstep(-.10,.06,d));
  vec3 skin = linearToOutputTexel(texel / max(texel.a,.001)).rgb;
  skin *= mix(vec3(1.),vec3(.90,.77,.75),phases.y);
  skin *= mix(vec3(1.),vec3(.50,.65,.86),phases.z);
  float wet = smoothstep(-.06,.34,d);
  vec3 tint = skin * vec3(.61,.94,1.03) + vec3(.005,.04,.07);
  tint = mix(tint, background * vec3(.28,.46,.58), smoothstep(.95,4.8,d));
  float a = (1. - .20*wet) * (1. - smoothstep(3.1,9.,d));
  return mix(background, mix(skin,tint,wet), a * texel.a) + phases.z*scattered;
}

vec3 scatter(vec2 id) {
  vec3 h = fract(id.xyx*vec3(.1031,.1030,.0973));
  h += dot(h,h.yzx+33.33);
  return fract((h.xxy+h.yzz)*h.zyx);
}

// Flashes from stirred plankton. Resolve dots in world space, with a wider
// footprint at distant zooms to avoid subpixel shimmer.
float plankton(vec2 p, float t, float pixelScale) {
  vec2 grid = p*3.6;
  vec3 hash = scatter(floor(grid));
  vec2 uv = fract(grid)-.18-.64*hash.xy;
  float footprint = clamp(pixelScale*3.6,.045,.32);
  float pulse = smoothstep(.42,.96,sin(6.28*hash.z+3.*t));
  return pulse*(1.-smoothstep(.05,.1+footprint,length(uv)))*(.13/footprint);
}

// Diffuse silhouette only. At this depth neither the hide nor the spine
// breaks the surface. The bend travels back along the narrowing tail.
float passingShadow(vec2 p, float t) {
  vec2 a=mat2(.978,.208,-.208,.978)*p;
  a.x-=(t-14.)*4.84;
  a.y+=sin(t*1.38+.18*a.x)*mix(.71,4.31,1.-smoothstep(-28.,0.,a.x));
  float u=a.x;
  a.y=abs(a.y);
  float body=length((a-vec2(5.,0.))/vec2(21.,6.1));
  float tail=length((a+vec2(13.,0.))/vec2(16.,2.44));
  float fin=length(vec2((u-7.+a.y*.68)/3.16,(a.y-6.)/9.36));
  float fluke=length(vec2((u+24.+a.y*.71)/2.12,(a.y-2.)/7.82));
  return 1.-smoothstep(.69,1.24,min(min(body,tail),min(fin,fluke)));
}

// The wave spreads beyond the whitewater and outlasts airborne spray.
float wash(float r,float age,float size,float frothiness) {
  float fade=smoothstep(0.,.32,age)*(1.-smoothstep(.48,5.4,age));
  float crest=r-1.45*size-age*(1.44+.42*size);
  float rim=exp(-5.6*abs(crest))+.43*exp(-8.3*abs(crest+.82));
  float swell=exp(-.54*abs(crest))*(.24+.17*cos(crest*7.6));
  float whitewater=(1.-smoothstep(1.3*size,3.5*size+.63*age,r))
      *(1.-smoothstep(.5,4.65,age))*(.36+frothiness);
  return size*fade*((rim+swell)*(.15+.78*frothiness)+whitewater);
}

vec3 water(vec3 ray, vec2 p, float depth, float tide, float pixelScale) {
  float t = clock;
  float dawn = phases.x, dusk = phases.y, night = phases.z;
  float warm = dawn + dusk;
  vec3 foamLight = mix(vec3(.958,1.,.984),vec3(1.,.78,.61),warm);
  foamLight = mix(foamLight,vec3(.45,.68,.78),night);
  vec2 flow = vec2(t * .019, t * .014);
  float shelf = seaNoise(p * .006);
  float lake = seaNoise(p * .021 + flow * .08);
  // Overlapping swells, wind-driven wavelets and capillary ripples.
  vec2 longwave = slope(p * vec2(.018, .032) + flow);
  vec2 curl = slope(skew * p * vec2(.034,.065) - flow * 1.32 + .005 * longwave);
  vec2 wave = slope(twist * p * vec2(.071,.11) + flow * 1.71 + curl * .007);
  vec2 fine = slope(p * vec2(.125,.23) - flow * 2.4 + .008 * wave);
  vec2 normal = longwave * .60 + curl * .45 + wave * .34 + fine * .26;
  vec2 offset=p-eventData.xy;
  float calm=0.;
  if(eventKind==EVENT_MIRROR) {
    // A lull opens around the moon and closes from the windward side.
    float lull=smoothstep(0.,21.,eventData.z)*(1.-smoothstep(36.,59.,eventData.z));
    float r=length(offset-vec2(6.,-6.))+8.*(lake-.5)+1.5*curl.x;
    calm=eventData.w*(1.-smoothstep(16.*lull,5.+44.*lull,r));
    normal*=1.-.93*calm;
    longwave*=1.-.89*calm;
  }
  // The city retains its true relief and perspective. Test the ray at the
  // floor so that the shoreline of the mask does not shift while zooming.
  vec2 district=p-sunkenCity.xy+ray.xz*(min(depth,13.)/-ray.y);
  float distant=dot(district,district)/(sunkenCity.z*sunkenCity.z);
  float city=(1.-smoothstep(.75,1.,distant))*smoothstep(.75,1.9,depth);
  float d = depth > .72 ? .72 + (depth - .72) / mix(.28,1.,city) : max(depth, 0.);
  vec2 uv = vUv + normal * min(.105+.057*city, .067 * d) / (pixels * pixelScale);
  float occluder = -eye.y - ray.y * viewDepth(uv);
  if (occluder < 0.) uv = vUv;

  vec3 bed = readColor(uv);
  float drop = smoothstep(1.56, 8.3, d + (shelf - .5) * d * .38);
  // The higher roofs break through the haze, without turning the entire
  // city into a shallow turquoise reef with a visible circular boundary.
  drop=mix(drop,.89+.11*smoothstep(3.,9.,d),city);
  float bay = smoothstep(.18, 3.5, d);
  vec3 coast = mix(vec3(.46,.79,.78), vec3(.136,.637,.691), bay);
  vec3 offshore = mix(vec3(.056,.253,.426), vec3(.087,.403,.536), .20 + shelf * .73);
  vec3 sea = mix(coast, offshore, drop);
  vec3 sunrise = mix(vec3(.42,.76,.78),vec3(.22,.365,.55),drop);
  // Water in the shade stays blue. Only facets facing west reflect the
  // warm sky, so the colour across the shelf remains continuous.
  vec3 sunset = mix(mix(vec3(.39,.64,.64),vec3(.15,.46,.51),bay),
                    vec3(.085,.235,.346),drop);
  // Keep the shelf translucent and greener than the moon's silver path.
  vec3 tidal = mix(vec3(.17,.434,.47),vec3(.028,.283,.337),bay);
  vec3 moonlit = mix(tidal,vec3(.020,.095,.178),drop);
  sea = mix(sea,sunrise,dawn)*(1.-dusk-night) + sunset*dusk + moonlit*night;
  if (winter) {
    vec3 shallows = mix(vec3(.43,.77,.81),vec3(.06,.405,.53),bay);
    vec3 fjord = mix(shallows,vec3(.037,.142,.277) + shelf*vec3(.043,.063,.116),drop);
    sea = mix(sea,fjord * mix(vec3(1.),vec3(.29,.42,.56),night),.87 - .48*warm);
  }
  sea += vec3(.024,.074,.073) * (lake - .47) + vec3(.016,.022,.027) * (shelf - .5);
  // Light filaments on the sandy floor, drifting independently of the surface.
  vec2 seabed = p + ray.xz * min(d, 6.) * .58;
  vec2 q = seabed * .049 + curl * .011 + .005 * longwave;
  float caustic = froth(q + flow * .39) * froth(skew * q * 1.09 - flow * .47);
  caustic += .17 * froth(q + flow * .39);
  bed *= 1. + .19 * caustic * smoothstep(0.,.8,d);
  // Cooler shadows remain visible under clear water even after red light is lost.
  vec3 filtered = bed * mix(vec3(1.), vec3(.54,.99,1.16), smoothstep(0.,2.75,d));
  float openWater = smoothstep(3.4, 7.65, d);
  float absorption = mix(1. - .94 * exp(-.57 * d), 1., openWater);
  vec3 result = mix(filtered, sea, absorption);
  // Only the inner wall of the sinkhole falls away into indigo.
  float shaft = (1.-smoothstep(9.,14.,length(p-sinkhole)))*smoothstep(3.,10.,d);
  result = mix(result,vec3(.012,.082,.225)*(.72+.43*lake)*(1.-.65*night),shaft);
  float shade = 1. - smoothstep(.10,.89,bed.g*(1.+.47*warm+1.56*night));
  result *= 1. - (1. - openWater) * bay * .48 * shade;
  result += (1. - openWater) * smoothstep(1.8,3.5,d) * shade * vec3(.01,.043,.056);
  result += .022 * vec3(.76,1.,1.) * caustic * bay * (1. - openWater);
  if(city>0.) {
    float deep=occluder<0. ? d : occluder;
    float silt=seaNoise(.017*district+.22*flow+.009*longwave);
    float clarity=.27+.34*silt+.10*caustic-.10*smoothstep(.022,.14,pixelScale);
    float transmission=(1.-smoothstep(3.6,10.65,deep))*clarity;
    vec3 stone=bed*vec3(.46,.84,.95)+vec3(.004,.023,.048)*(1.-.71*night);
    // Sediment veils the lower courses. A little caustic light catches the
    // chipped upper edges while both terraces fade into the same open blue.
    float patina=seaNoise(.23*district+.02*normal);
    stone*=.84+.32*patina-.39*shade+.21*caustic;
    float terrace=1.-smoothstep(8.,11.7,deep);
    vec3 haze=sea+vec3(.005,.049,.043)*terrace*(.48+lake)*(1.-.68*night);
    result=mix(result,mix(haze,stone,transmission),city);
  }
  float moving = smoothstep(0.,.7,d);
  if(eventKind==EVENT_LEVIATHAN) {
    float shape=passingShadow(offset+normal*.53,eventData.z);
    result*=1.-.58*eventData.w*shape*openWater;
  }
  float surface = 1.;
  if (hasAnimals) result = swimmers(result,ray,d,surface);
  moving *= surface;
  vec3 view = normalize(ray);
  float fresnel = pow(1. + view.y, 3.);
  result += moving * (vec3(.48,.76,.97) * fresnel * .39 +
    (normal.y * .029 + normal.x * .015 + longwave.y * .025) * mix(.6,1.,drop)) * (1.-.48*night);
  // Small wind streaks only appear when two deep-water swells meet.
  float wind = seaNoise(p * vec2(.014,.045) + flow * .69);
  float spindrift = smoothstep(.61,.84,wind) * smoothstep(.46,.79,curl.y) *
    smoothstep(.15,.84,longwave.y + .23*wave.y);
  result += surface * openWater * spindrift * (.15 + .38 * max(0., fine.y)) * (1.-.58*night);

  // Broken sun path, strongest on the windward faces of short waves.
  vec3 n = normalize(vec3(normal.x * .25, 1., normal.y * .25));
  // Track a single reflection across the afternoon. At twilight the sun
  // stays in the west while the moon brightens on the opposite side.
  bool twilight = dusk>0. && night>0.;
  float moon = twilight ? 1. : night;
  float span = min(1.,pixels.x/pixels.y*.64);
  vec3 sun = mix(vec3(.46,.76,-.49),vec3(.29,.59,-.77),dawn);
  sun = mix(sun,vec3(-.22*span,.61,-.765),twilight ? 1. : dusk);
  vec3 reflection = mix(sun,normalize(vec3(.216*span,.612,-.764)),moon);
  vec3 halfVector = normalize(normalize(reflection) - view);
  float highlight = clamp(dot(n, halfVector),0.,1.);
  float glint = pow(highlight, 967.) + .45 * pow(highlight, 1750.);
  float path = reflection.x-view.x;
  float haze = exp(-5.8*path*path)*(.39+.61*vUv.y);
  float skyWash = moving * (.34+.66*drop) * (.72+.42*lake+.15*normal.y);
  vec3 light = mix(vec3(1.,.979,.90),vec3(1.,.705,.43),dawn);
  float shine = mix(.67,1.1,dawn);
  vec3 reflected = skyWash*dawn*vec3(.47,.225,.19)*haze;
  reflected += light * moving * ((.046+.22*dawn)*pow(highlight, 35.)
    + glint*shine) * (.09 + 1.15*lake);
  result += reflected*(1.-dusk-night);

  if (night>0.) {
    if(eventKind==EVENT_METEORS) {
      // Several differently paced streaks reflected on the crests. Only
      // one head is bright at a time and the broken tail cools to blue.
      float epoch=floor(eventData.z/3.9);
      vec3 h=scatter(vec2(epoch,8.));
      float u=mod(eventData.z,3.9)*(.65+.41*h.z);
      vec2 a=offset+.41*normal-vec2(38.*(h.x-.5),22.*(h.y-.51));
      a=mat2(.80,-.60,.60,.80)*a;
      a.x-=38.*(u-.52);
      float streak=exp(-7.5*abs(a.y)-.165*abs(a.x))*(1.-smoothstep(0.,.6,a.x));
      float star=exp(-2.78*length(a));
      float halo=exp(-.73*length(a));
      result+=eventData.w*surface*moving*smoothstep(.0,.17,u)*(1.-smoothstep(.73,1.44,u))
        *(vec3(1.,1.,.87)*star+vec3(.45,.78,1.)*(streak*1.47+.46*halo))*(.59+.77*lake);
    }
    // A long, broken column of silver. Only the wavelets facing the moon
    // catch its brightest light. The wider penumbra fades near the camera.
    float across = path/span + .061*normal.x + .025*curl.x;
    float column = exp(-116.*across*across);
    float veil = exp(-21.*across*across);
    float falloff = .12+.88*vUv.y*vUv.y;
    vec3 halo = vec3(.084,.166,.30)*veil + vec3(.21,.285,.32)*column;
    float facets = .16*pow(highlight,96.) + .91*glint;
    vec3 silver = vec3(.85,.96,1.)*facets*(.07+.48*veil+.45*column);
    result += night*moving*(halo*falloff*(.53+.54*lake+.18*normal.y)
      + silver*(.27+lake)*(.25+.75*vUv.y));
  }

  if (dusk>0.) {
    // Scale the sky reflection with the visible width on narrow screens.
    vec3 direction = normalize(sun);
    float across = (direction.x-view.x)/span + .062*normal.x + .018*curl.x;
    float distanceFade = .16+.84*vUv.y*vUv.y;
    float streak = exp(-67.*across*across);
    float veil = exp(-13.*across*across);
    float sunsetSky = (.48*streak+.32*veil)*distanceFade*(.69+.5*lake+.17*normal.y);
    result = mix(result,vec3(1.,.635,.31),saturate01(dusk*moving*sunsetSky));
    float face = clamp(dot(n,normalize(direction-view)),0.,1.);
    float glitter = pow(face,720.) + .55*pow(face,1550.);
    vec3 gold = vec3(1.,.63,.245)*.37*pow(face,72.) + vec3(1.,.80,.49)*glitter;
    result += gold*dusk*moving*(.25+.75*veil)*(.19+lake);
  }

  if (winter) {
    // Low winter sun and ribbons of reflected northern light, broken up by
    // the same swell as the moon. Fade in the open water outside the reef.
    float sky = night * openWater * moving * (.28 + .72 * vUv.y);
    vec2 a = (p + 2.*curl + 1.4*normal) * vec2(.1,.051);
    float band = a.y + .72*sin(a.x*.63 + .12*t) + .34*sin(a.x*1.7 + .21*t);
    float veil = .5+.5*sin(3.3*band + .11*t);
    vec3 polar = mix(vec3(.31,.12,.5),vec3(.024,.76,.51),.5+.5*sin(a.x+.14*t));
    result += sky * polar * (.07 + .33*veil*veil) * (.32 + lake + .25*normal.x);
    float gleam = exp(-12.*(view.x+.25)*(view.x+.25))*vUv.y;
    result += vec3(.38,.163,.045)*skyWash*gleam*(1.-night-warm);
  }

  // Two independent surf fronts with uneven, dissolving edges.
  float grains = seaNoise(p * .18 - flow * 1.22);
  float rim = d + tide + .068 * (grains - .5);
  float aa = .012 + min(.043, pixelScale * .25);
  float edge = 1. - smoothstep(.013, .028 + aa, abs(rim - .045));
  float cycle = fract(t * .143 + lake * .18);
  float width = .48 + 1.12 * (1. - cycle);
  float crest = abs(rim - width + normal.x * .057 + .23 * (lake-.5));
  float line = (1. - smoothstep(.014, .050 + aa, crest)) * smoothstep(.27,.55,grains * .44 + .56 * lake);
  line *= smoothstep(0.,.18, cycle) * (1. - smoothstep(.64,1.,cycle));
  float foam = edge * (.27 + .45 * grains) * (1.-.38*night)
    + line * .72 + .14 * exp(-crest * 7.) * grains;
  foam += .13 * (1. - smoothstep(.0,.36,rim)) * (grains + caustic);
  if(eventKind==EVENT_VENT) {
    float age=eventData.z;
    float r=length(offset+.18*normal)+.23*(grains-.5);
    float force=eventData.w*smoothstep(.93,3.41,length(hull.xy-eventData.xy));
    float heat=smoothstep(1.,7.,age)*(1.-smoothstep(11.,14.,age))
        +.6*smoothstep(13.,14.5,age)*(1.-smoothstep(15.,18.,age));
    float boil=heat*(1.-smoothstep(.54,2.36,r))*(.49+.6*grains+.56*caustic);
    // Pressure front, spray returning from the main column and the afterburst.
    float ripples=.71*wash(r,age-3.5,.59,grains)+wash(r,age-7.,1.1,grains)
        +wash(r,age-10.3,1.18,grains)+wash(r,age-12.1,.89,grains)
        +wash(r,age-14.,.61,grains)+wash(r,age-16.5,.78,grains);
    foam+=force*moving*(1.-exp(-.79*(boil+.88*ripples)))*smoothstep(.1,.8,d);
  }
  result = mix(result, foamLight, saturate01(foam));
  // Contact shade at the actual waterline follows the yaw of the boat.
  vec2 local = mat2(hull.w,hull.z,-hull.z,hull.w) * (p - hull.xy);
  float ellipse = length(local / vec2(.96, 2.43));
  float along = local.y / 2.36;
  float gunwale = abs(local.x) - .94 * (1.-along*along);
  float lap = abs(gunwale - .06 - .08 * sin(local.y*3.9+t*3.) + .07 * curl.y);
  float cap = 1. - smoothstep(.91,1.06,abs(along));
  result *= 1. - .43 * (1. - smoothstep(.58,1.26,ellipse));
  result += foamLight * (1. - smoothstep(.0,.10,lap)) * grains * cap * .83;
  float wake = 1. - texture2D(sceneColor, vUv).a;
  result = mix(result, foamLight*vec3(.93,1.,1.), wake * surface);
  if (winter) {
    // Stars from the gunwale lights glimmer beside the hull and disperse
    // along the existing wake. Keep fish and breaking crests visible.
    float light = exp(-.84*abs(ellipse-1.14));
    float trail = smoothstep(.015,.46,wake);
    float stars = plankton(p*.55 + .04*curl,t*.78,pixelScale*.55);
    result += vec3(1.,.56,.12)*surface*(.21*light + .42*trail + (light+trail)*stars);
  }
  if(eventKind==EVENT_PHANTOM){
    vec2 a=ghostLocal(offset)+.48*normal+.22*curl;
    float veil=eventData.w*ghost.z*moving;
    float astern=1.-smoothstep(0.,21.,abs(a.x+8.));
    float track=abs(a.y)-2.1+.27*min(a.x,0.);
    float trail=exp(-2.12*abs(track))*astern;
    float glow=exp(-.008*a.x*a.x-.055*a.y*a.y);
    float lamp=exp(-.83*abs(a.x+7.8)-.31*abs(a.y-3.));
    result+=veil*(vec3(.045,.56,.51)*(.32*glow+.65*trail)
        +vec3(1.,.58,.21)*lamp)*(.33+grains+.26*normal.y+.46*caustic);
  }
  if (night>.32) {
    float glow = smoothstep(.32,.94,night)*surface;
    // Only breaking crests and disturbances light up. Leave quiet troughs dark.
    float surf = exp(-4.3*crest)*smoothstep(.22,.62,.6*grains+.4*lake)
      * smoothstep(0.,.14,cycle)*(1.-smoothstep(.63,1.,cycle));
    float ripple = smoothstep(.33,.68,wind) * smoothstep(.25,.78,longwave.y+.46*curl.y)
      * smoothstep(.10,.67,wave.y+.4*fine.y);
    float swash = edge*smoothstep(.32,.76,.62*grains+.38*lake);
    float breaking = .39*surf + .22*swash + .37*openWater*ripple;
    float trail = smoothstep(.0,.56,wake);
    float power = glow*(breaking+trail*.70);
    float sparks = plankton(p+.11*longwave,t,pixelScale);
    vec3 blue = mix(vec3(.006,.4,.90),vec3(.055,1.,.77),grains);
    if(eventKind==EVENT_BLOOM) {
      // Light only the steep side of swells. The bow and fresh wake
      // continue to excite plankton even in the darker troughs.
      float u=eventData.z;
      vec2 front=offset-vec2(.32,-.12)*(u-21.);
      float radius=length(front)+9.*(lake-.5)+4.*(wind-.5);
      float spread=smoothstep(0.,18.,u);
      float ebb=smoothstep(29.,47.,u);
      float bloomArea=eventData.w*(1.-smoothstep(8.*spread,6.+28.*spread,radius))
          *smoothstep(-8.,3.,radius+10.-42.*ebb);
      float cresting=smoothstep(.08,.69,curl.y+.41*wave.y+.51*longwave.y);
      float disturbance=exp(-abs(gunwale)*3.2)*cap+trail;
      power+=glow*bloomArea*(.13+.94*cresting+1.3*disturbance)*(.3+wind);
      result+=glow*bloomArea*vec3(.002,.07,.19)*(.46+cresting);
    }
    if(eventKind==EVENT_RIVER) {
      // A winding cold current with a diffuse core and discrete blooms
      // below the surface. Parallax and refraction separate it from foam.
      vec2 a=twist*(offset+ray.xz*2.1+normal*.21);
      float bend=5.3*sin(.157*a.x)+1.35*sin(.39*a.x);
      float width=2.1+3.3*lake;
      float band=exp(-pow(abs(a.y-bend)/width,2.));
      float eddy=exp(-pow(abs(a.y-bend-6.*sin(.21*a.x))/2.35,2.));
      float light=glow*eventData.w*smoothstep(1.,4.,d)*(1.-smoothstep(17.,45.,abs(a.x)));
      // The leading and trailing fronts travel along the same current.
      float front=a.x+4.*(lake-.5)-3.54*(eventData.z-9.);
      light*=smoothstep(-135.,-108.,front)*(1.-smoothstep(-9.,14.,front));
      vec2 drift=a-vec2(.54*eventData.z,0.);
      float clusters=seaNoise(.044*drift);
      float star=plankton(.47*drift,t*.51,.47*pixelScale);
      vec3 hue=mix(vec3(.32,.14,.94),vec3(.01,.94,.92),smoothstep(.2,.72,clusters));
      result+=light*(band+.48*eddy)*(hue*(.11+.21*clusters+.33*star)+vec3(.7,1.,1.)*star*.66);
    }
    if(calm>0.) {
      vec2 a=offset-vec2(6.,-6.)+vec2(.26*curl.x,.47*wave.y+.23*longwave.y);
      float radius=length(a*vec2(1.,.86));
      float disk=1.-smoothstep(2.86,3.24,radius);
      float sheen=exp(-.19*abs(a.x))*exp(-.047*abs(a.y));
      float broken=1.-smoothstep(0.,.42,wake);
      vec3 still=vec3(.014,.071,.153)+vec3(.15,.33,.45)*sheen;
      still+=vec3(.72,.85,.94)*(disk*.82+.22*exp(-.25*radius));
      still+=.04*vec3(.56,.91,1.)*plankton(p*.15,t*.14,pixelScale*.15);
      result=mix(result,still,calm*openWater*surface*broken*smoothstep(.92,1.8,ellipse)*.92);
      power*=1.-calm*(1.-trail);
    }
    result += blue*power*(.34+.7*grains)+vec3(.42,1.,1.)*sparks*power*1.44;
  }
  return result;
}

// A moving patch of sky, projected onto both rock and water. Rain rings
// stay in world space while the little airborne streaks cross the surface.
vec3 weather(vec3 rgb,vec2 p,float depth,float px) {
  float t=eventData.z;
  vec2 a=p-eventData.xy;
  vec2 q=a-vec2(1.,.19)*(t-(eventKind==EVENT_CLOUD?18.:28.))*1.53;
  if(eventKind==EVENT_PHANTOM) q=ghostLocal(a)*vec2(1.,2.35);
  if (eventKind==EVENT_FOG) q.y*=1.74;
  float clouds=.65*seaNoise(q*.004)+.35*seaNoise(q*.013+vec2(0.,t*.002));
  float field=(1.-smoothstep(10.,57.,length(q)+17.*(.5-clouds)))*eventData.w;
  float shade=smoothstep(.14,.71,clouds)*field;
  if(eventKind==EVENT_CLOUD) return rgb*(1.-shade*vec3(.28,.22,.14));
  vec3 mist=mix(vec3(.76,.878,.89),vec3(.18,.32,.44),phases.z);
  if(eventKind==EVENT_FOG || eventKind==EVENT_PHANTOM) {
    float strands=seaNoise(q*vec2(.006,.036)+vec2(.007*t,0.));
    if(eventKind==EVENT_PHANTOM) field*=.32+.68*smoothstep(5.,21.,length(q));
    return mix(rgb,mist,field*smoothstep(.16,.68,clouds*.7+.3*strands)*.74);
  }
  rgb=mix(rgb*(1.-shade*vec3(.42,.32,.24)),mist,shade*.18);
  if(depth>0.) {
    vec2 cell=twist*p*.82;
    vec3 h=scatter(floor(cell));
    float u=fract(t*1.46+h.z);
    vec2 loc=fract(cell)-.21-.58*scatter(floor(cell)+floor(t*1.46+h.z)).xy;
    float ripple=1.-smoothstep(.008,.02+min(.057,px),abs(length(loc)-u*.33));
    rgb+=mist*field*.42*ripple*(1.-u)*smoothstep(.04,.17,u)*(1.-smoothstep(.41,.62,u));
  }
  vec2 streak=vec2(p.x+.31*p.y,p.y-t*16.)*vec2(.73,.42);
  vec3 jitter=scatter(floor(streak));
  vec2 f=fract(streak)-.15-.7*jitter.xy;
  float flash=1.-smoothstep(.23,1.,length(f*vec2(18.,5.8)));
  return rgb+mist*field*flash*.36*jitter.z;
}

void main() {
  vec2 screen = vUv * 2. - 1.;
  vec4 farPoint = rayMatrix * vec4(screen, 1., 1.);
  vec3 ray = farPoint.xyz - eye * farPoint.w;
  vec2 p = eye.xz - ray.xz * eye.y / ray.y;
  float depth = -eye.y - viewDepth(vUv) * ray.y;
  float tide = .072 * sin(.93 * clock + p.x * .37 + sin(p.y * .63))
             + .036 * sin(1.72 * clock + .83 * p.y + .51 * p.x);
  float pixelScale = length(dFdx(p));
  vec3 color;
  if (depth + tide > 0.) {
    color = water(ray, p, depth, tide, pixelScale);
  } else {
    color = readColor(vUv);
    // Soft ambient occlusion at small contacts on sand and foliage.
    float ao = 0.;
    for (int i=0; i<6; ++i) {
      float a = float(i) * 2.39996;
      vec2 offset = vec2(sin(a), cos(a)) * (.14 + .089 * float(i));
      float delta = -eye.y - viewDepth(vUv + offset / (pixels * pixelScale)) * ray.y - depth;
      ao += smoothstep(.04, .39, -delta) * (1. - smoothstep(.59,1.8,-delta));
    }
    color *= 1. - .042 * ao;
    float surface = 1.;
    if (hasAnimals) color = swimmers(color,ray,depth,surface);
  }
  if(eventKind==EVENT_RAIN || eventKind==EVENT_CLOUD || eventKind==EVENT_FOG || eventKind==EVENT_PHANTOM)
    color=weather(color,p,depth,pixelScale);
  if (winter) {
    // A little blue haze at the far edge, leaving the centre clear for fishing.
    vec3 mist = mix(vec3(.76,.87,.95),vec3(.16,.25,.43),phases.z);
    color = mix(color,mist,.012 + .085*smoothstep(.14,1.,screen.y));
    color *= vec3(1.) - vec3(.26,.20,.12) * smoothstep(.57,1.56,dot(screen,screen));
  }
  float vignette = dot(screen * vec2(.83, .78), screen * vec2(.83, .78));
  color = color * (1.036 - .096 * vignette) + vec3(.006,.007,.012);
  gl_FragColor = vec4(color, 1.);
}
