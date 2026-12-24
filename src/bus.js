/**
 * @fileoverview The campus shuttle bus, small enough to wear over a kart: the
 * Campus Circulator item, and the Beartle Bus over the title screen.
 */

import * as THREE from 'three';

const GLASS = '#1b2733';
/** The height of the bus's roof, in meters. */
export const BUS_ROOF = 1.52;

/** @type {!Map<string, !THREE.Group>} Each bus by its lettering, built once and copied. */
const models = new Map();

/**
 * @param {string} name What's painted on its sides and back.
 * @return {!THREE.Group} The bus, facing +x, without wheels: a kart under it has its own.
 */
export function busMesh(name) {
  if (!models.has(name)) models.set(name, build(name));
  return models.get(name).clone();
}

/** @return {!THREE.Group} */
function build(name) {
  const face = (width, draw) => new THREE.MeshPhongMaterial({map: panel(width, draw), shininess: 80, specular: '#777777'});
  const lettering = (g, size, x, y) => {
    g.fillStyle = '#ffffff';
    g.font = `italic 900 ${size}px Arial, sans-serif`;
    g.fillText(name, x, y);
  };
  const side = face(512, (g) => {
    g.fillStyle = GLASS;
    for (let x = 18; x < 490; x += 80) g.fillRect(x, 16, 70, 44);
    lettering(g, 40, 256, 91);
  });
  const front = face(256, (g) => {
    g.fillStyle = GLASS;
    g.fillRect(20, 14, 216, 50);
    g.fillStyle = '#fff3b0';
    g.fillRect(16, 100, 38, 18);
    g.fillRect(202, 100, 38, 18);
  });
  const back = face(256, (g) => {
    g.fillStyle = GLASS;
    g.fillRect(36, 12, 184, 42);
    lettering(g, 32, 128, 88);
    g.fillStyle = '#ff3b30';
    g.fillRect(10, 106, 34, 16);
    g.fillRect(212, 106, 34, 16);
  });
  const roof = new THREE.MeshPhongMaterial({color: '#f4f4f1', shininess: 60, specular: '#ffffff'});
  const shell = new THREE.Mesh(new THREE.BoxGeometry(4.7, 1.2, 1.96), [front, back, roof, roof, side, side]);
  shell.position.set(0.1, BUS_ROOF - 0.6, 0);
  return new THREE.Group().add(shell);
}

/**
 * @param {number} width
 * @param {function(!CanvasRenderingContext2D)} draw Adds windows, lights and lettering, centered on the point given.
 * @return {!THREE.CanvasTexture} One face of the bus: white over a WashU red band.
 */
function panel(width, draw) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f4f4f1';
  g.fillRect(0, 0, width, 128);
  g.fillStyle = '#a51417';
  g.fillRect(0, 70, width, 40);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  draw(g);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
