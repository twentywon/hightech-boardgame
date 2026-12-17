import * as T from "three";

/** One cupped leaf, with a narrow stalk, a broad blade and crimped edges. */
export function lettuceBlade() {
  const blade = new T.PlaneGeometry(1, 1, 40, 52);
  const points = blade.getAttribute("position"), uv = blade.getAttribute("uv");
  for (let k = 0; k < points.count; k++) {
    const u = uv.getX(k) * 2 - 1, v = uv.getY(k);
    const edge = u ** 2, r = Math.sin(Math.PI * v) ** .47;
    const crimp = Math.sin(56*v + u * 3) * .6 + .4 * Math.sin(113*v - u * 5);
    const width = .032 * (1-v) + (.225 + .275 * v) * r;
    const x = width * u * (1 + edge * (.09 * crimp + .065 * Math.sin(24*v))) + .021*Math.sin(6*v);
    const tip = v ** 5 * Math.sin(u * 19 + 3*v);
    const y = .012 + .008 * Math.exp(-90*u*u) + edge*r*(.041 + .04*crimp)
      + .012 * r * Math.cos(48*v - 7*Math.abs(u)) + .034 * v**4 + .019 * tip;
    points.setXYZ(k, x, y, .49-v + .018*tip + edge*v*.043);
  }
  blade.computeVertexNormals();
  return blade;
}

/** A soft pale rib and paired smaller veins. UV bends them together with the blade. */
export function leafSkin() {
  const c = document.createElement("canvas");
  c.width = 384;
  c.height = 512;
  const pen = c.getContext("2d")!;
  const pixels = pen.createImageData(c.width, c.height);
  for (let y = 0, k = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      const u = Math.abs(x / 192 - 1), v = y / 512;
      const noise = Math.sin(52*u+36*v)*Math.cos(112*v-26*u)*.12 + .07*Math.sin(139*u+45*v)*Math.sin(217*v);
      const light = Math.max(0, v ** 1.8 * (1-.6*u) + .25*(1-u) + noise);
      pixels.data[k++] = 40+light*127;
      pixels.data[k++] = 99+light*103;
      pixels.data[k++] = 28+light*40;
      pixels.data[k++] = 255;
    }
  }
  pen.putImageData(pixels,0,0);
  pen.lineCap = "round";
  for (const sign of [-1,1]) for (let i = 0; i < 10; i++) {
    const y = 485-i*45+(sign===1?9:0);
    pen.lineWidth = 1.2 + y/165;
    pen.strokeStyle = "#ddf79582";
    pen.beginPath();
    pen.moveTo(192,y);
    pen.bezierCurveTo(192+sign*31,y-35,192+sign*119,y-28,192+sign*169,y-88);
    pen.stroke();
    for (let j = 0; j < 5; j++) {
      pen.lineWidth = 1;
      pen.strokeStyle = "#e1fc9980";
      pen.beginPath();
      pen.moveTo(192+sign*(29+j*23),y-18-j*9);
      pen.lineTo(192+sign*(55+j*25),y-56-j*8);
      pen.stroke();
    }
  }
  pen.fillStyle = "#edffb9ba";
  pen.beginPath();
  pen.moveTo(160,512); pen.quadraticCurveTo(190,352,192,18); pen.quadraticCurveTo(197,352,224,512);
  pen.fill();
  const skin = new T.CanvasTexture(c);
  skin.colorSpace = T.SRGBColorSpace;
  skin.anisotropy = 4;
  return skin;
}
