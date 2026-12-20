import * as T from "three";
import { model } from "./models.js";
import { clean } from "./world.js";
import { renderer } from "./view.js";

// Photograph the actual mesh once per catalogue entry, outside the VHS pass.
const cache = new Map(),
  size = 320;
const studio = new T.Scene(),
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
camera.position.z = 4;
const key = new T.DirectionalLight(0xffefd7, 4.2),
  rim = new T.DirectionalLight(0xbde3ff, 3);
key.position.set(-4, 6, 5);
rim.position.set(1, 2, -3);
studio.add(key, rim, new T.HemisphereLight(0xe4efff, 0x63564d, 1.52));
const target = new T.WebGLRenderTarget(size, size, {
  colorSpace: T.SRGBColorSpace,
});
const canvas = document.createElement("canvas");
canvas.width = canvas.height = size;
const ctx = canvas.getContext("2d"),
  image = ctx.createImageData(size, size);
const pixels = new Uint8Array(size * size * 4);
export function icon(id, q) {
  const key = id === 1 && q === 0 ? "emptyBox" : id;
  if (cache.has(key)) return cache.get(key);
  const object = model({ id }, studio);
  if (key === "emptyBox")
    for (const head of object.userData.matches) head.visible = false;
  object.rotation.set(0.26, -0.43, 0.04);
  if (id === 0) object.userData.lid.rotation.z = 2.33;
  const box = new T.Box3().setFromObject(object, true);
  const span = box.getSize(new T.Vector3());
  const scale = 1.89 / Math.max(span.x, span.y);
  object.position.copy(box.getCenter(new T.Vector3())).multiplyScalar(-scale);
  object.scale.setScalar(scale);
  const previous = renderer.getRenderTarget(),
    color = renderer.getClearColor(new T.Color()),
    alpha = renderer.getClearAlpha();
  try {
    renderer.setRenderTarget(target);
    renderer.setClearColor(0, 0);
    renderer.render(studio, camera);
    renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels);
  } finally {
    renderer.setRenderTarget(previous);
    renderer.setClearColor(color, alpha);
    studio.remove(object);
    clean(object);
  }
  for (let i = 0; i < size; i++) {
    const offset = i * size * 4;
    image.data.set(
      pixels.subarray(offset, offset + size * 4),
      (size - i - 1) * size * 4,
    );
  }
  ctx.putImageData(image, 0, 0);
  const url = canvas.toDataURL();
  cache.set(key, url);
  return url;
}
