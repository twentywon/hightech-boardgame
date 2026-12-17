import * as T from "three";

/** Trace a ray through the sphere in the rolling marble's frame. Window reflections stay in the room. */
export function marbleGlass() {
  return new T.ShaderMaterial({
    uniforms: { dye: { value: new T.Color() }, fade: { value: 1 } },
    transparent: true,
    vertexShader: `
      varying vec3 localN, localEye, viewN, viewEye;
      void main(){
        vec4 eye = modelViewMatrix * vec4(position,1.);
        localN = normal;
        localEye = (-eye.xyz * mat3(modelViewMatrix));
        viewN = normalMatrix * normal;
        viewEye = -eye.xyz;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      varying vec3 localN, localEye, viewN, viewEye;
      uniform vec3 dye;
      uniform float fade;
      void main(){
        vec3 n = normalize(viewN), eye = normalize(viewEye);
        vec3 pos = normalize(localN);
        vec3 ray = refract(-normalize(localEye), pos, 1./1.51);
        float path = -2. * dot(pos,ray);
        float facing = clamp(dot(n,eye),0.,1.);
        float rim = pow(1.-facing,2.);
        float fresnel = .04 + .96 * pow(1.-facing,5.);
        // Twisted, tapered ribbons of opaque glass inside the clear coloured casing.
        vec3 body = dye * (.36 + .8*facing) + vec3(.036,.025,.014);
        float ribbon = 0.;
        for (int i=1;i<20;++i) {
          vec3 p = pos + ray * (float(i) * path / 20.);
          float a = 2.15 * p.y + .28;
          vec2 q = mat2(cos(a),sin(a),-sin(a),cos(a)) * p.xz;
          float bound = 1.-smoothstep(.59,.71, dot(p,p)+.28*q.x*q.x);
          float strip = abs(q.y+.08*q.x*q.x-.03);
          ribbon = max(ribbon, bound*(1.-smoothstep(.048,.145,strip)));
        }
        vec3 milk = mix(dye,vec3(.96,.985,.94),.39);
        body = mix(body, milk * (.49 + .54 * facing + .23*n.y), ribbon*.81);
        vec2 xy = n.xy - eye.xy * .45;
        // Colour concentrated at the lower edge opposite the window.
        float caustic = exp(-38.*pow(abs(length(xy-vec2(-.02,.12))-.84),2.)) *
                         smoothstep(.06,.87,xy.x*.65-xy.y);
        body = body*(1.-.8*rim) + (dye*1.4+vec3(.14,.14,.09))*caustic;
        vec3 reflected = reflect(-eye,n);
        vec2 w = reflected.xy - vec2(-.52,.58);
        w = mat2(.86,-.51,.51,.86)*w;
        float pane = (1.-smoothstep(.23,.29,abs(w.x))) * (1.-smoothstep(.09,.14,abs(w.y))) *
                    smoothstep(.009,.027,abs(w.x-.027))*smoothstep(-.05,.18,reflected.z);
        float key = pow(max(0.,dot(reflected,normalize(vec3(-.27,.72,.63)))),95.);
        float edge = smoothstep(.85,.99,reflected.y) + .64*smoothstep(.92,1.,reflected.x);
        vec3 light = mix(vec3(.072,.047,.025),vec3(.75,.87,1.),smoothstep(-.4,.8,reflected.y));
        vec3 color = mix(body,light,fresnel) + vec3(.88,.96,1.)*(.82*pane+1.15*key+.26*edge);
        gl_FragColor = vec4(color,fade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
