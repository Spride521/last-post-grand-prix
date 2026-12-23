// camera.js — an elevated chase camera: the world rotates so the player's
// heading points up-screen, with smooth heading follow and a speed zoom.

import { angleWrap } from './kart.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

export function makeCamera() {
  return { x: 0, y: 0, heading: -Math.PI / 2, scale: 8.6, shake: 0 };
}

// Follow the player: sit a little behind and below centre so the road ahead,
// the grid and the first pickup row all fit in the cover frame.
export function updateCamera(cam, player, dt, snap = false, zoomOut = false) {
  const targetHeading = player.spinTime > 0 ? cam.heading : player.heading;
  if (snap) {
    cam.x = player.x; cam.y = player.y; cam.heading = targetHeading;
  } else {
    const posRate = Math.min(1, 7 * dt);
    cam.x += (player.x - cam.x) * posRate;
    cam.y += (player.y - cam.y) * posRate;
    const turn = angleWrap(targetHeading - cam.heading);
    cam.heading += turn * Math.min(1, 3.4 * dt);
  }
  const boosting = player.boostTime > 0 || player.expressTime > 0;
  // Title and countdown pull back so the whole grid, the arch, the first
  // envelope row and the opening bend share one frame.
  const targetScale = zoomOut ? 7.55
    : boosting ? 7.7 : player.speed > 26 ? 8.1 : 8.6;
  cam.scale += (targetScale - cam.scale) * Math.min(1, 2.2 * dt);
  cam.shake = Math.max(0, cam.shake - dt * 26);
}

// Apply the world transform. Player anchor sits below centre (y = 478) so
// roughly 55 m of road ahead is visible and 28 m behind.
export function applyCamera(ctx, cam, time) {
  const jitterX = cam.shake > 0 ? Math.sin(time * 71) * cam.shake * 0.35 : 0;
  const jitterY = cam.shake > 0 ? Math.cos(time * 83) * cam.shake * 0.35 : 0;
  ctx.translate(VIEW_W / 2 + jitterX, 478 + jitterY);
  ctx.scale(cam.scale, cam.scale);
  ctx.rotate(-Math.PI / 2 - cam.heading);
  ctx.translate(-cam.x, -cam.y);
}

// Project a world point to screen pixels (for banners and labels that must
// stay readable while the world rotates beneath them).
export function project(cam, x, y) {
  const dx = x - cam.x, dy = y - cam.y;
  const rot = -Math.PI / 2 - cam.heading;
  const cos = Math.cos(rot), sin = Math.sin(rot);
  return {
    x: VIEW_W / 2 + (dx * cos - dy * sin) * cam.scale,
    y: 478 + (dx * sin + dy * cos) * cam.scale,
  };
}

// Screen angle of a world direction, for drawing the finish arch banner.
export function screenAngle(cam, worldAngle) {
  return worldAngle - Math.PI / 2 - cam.heading;
}
