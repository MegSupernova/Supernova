import * as THREE from "three";
import { clamp, smooth } from "./config";

/*
 * Rotolamento: dal percorso (quanta strada, a che velocità, in che direzione) alla posa.
 * L'angolo è la strada diviso il raggio di contatto, non un'animazione a tempo: niente
 * slittamento. Il raggio è ritoccato di pochi punti percentuali perché il viaggio sia fatto
 * di giri interi e il pupo arrivi dritto.
 */

/** Raggio di contatto (come nella caduta: corpo + pelo che non si schiaccia) */
const CONTACT = 1.06;

export const rollRadius = (length: number) =>
  length /
  (Math.max(1, Math.round(length / (2 * Math.PI * CONTACT))) * 2 * Math.PI);

export interface RollPose {
  quaternion: THREE.Quaternion;
  /** saltelli (raggi) */
  hop: number;
  /** schiacciamento verticale nel mondo (1 = forma normale) */
  stretch: number;
}

export function createRollingAnimation() {
  const pose: RollPose = {
    quaternion: new THREE.Quaternion(),
    hop: 0,
    stretch: 1,
  };
  const heading = new THREE.Quaternion();
  const lean = new THREE.Quaternion();
  const roll = new THREE.Quaternion();
  const X = new THREE.Vector3(1, 0, 0);
  const Y = new THREE.Vector3(0, 1, 0);
  const Z = new THREE.Vector3(0, 0, 1);
  // molle: deformazione, dondolio in avanti (assestamento), inclinazione in curva
  let squash = 0;
  let squashV = 0;
  let rock = 0;
  let rockV = 0;
  let tilt = 0;
  let lastV = 0;
  let time = 0;

  return {
    pose,
    /** Colpetto elastico: partenza, arrivo */
    kick(power: number) {
      squashV -= power;
    },
    reset() {
      squash = squashV = rock = rockV = tilt = lastV = 0;
    },
    update(s: {
      dt: number;
      yaw: number;
      /** angolo di rotolamento (rad) */
      angle: number;
      /** velocità lungo la strada (raggi/s) */
      v: number;
      /** quanto curva (rad/s) */
      turn: number;
      vMax: number;
      /** appoggiato all'indietro (rad) */
      lean: number;
    }) {
      const { dt, v } = s;
      time += dt;
      const speed = clamp(Math.abs(v) / s.vMax, 0, 1);
      const accel = clamp((v - lastV) / Math.max(dt, 1e-3), -30, 30);
      lastV = v;
      // passi fissi: molle stabili anche con frame lunghi
      const n = Math.max(1, Math.ceil(dt / (1 / 120)));
      const h = dt / n;
      for (let i = 0; i < n; i++) {
        squashV += (-150 * squash - 9 * squashV) * h;
        squash += squashV * h;
        // il corpo resta indietro quando accelera e va oltre quando frena
        rockV += (-42 * rock - 4.2 * rockV - accel * 0.32) * h;
        rock += rockV * h;
      }
      tilt = THREE.MathUtils.damp(
        tilt,
        clamp(-s.turn * 0.22, -0.2, 0.2) * speed,
        5,
        dt,
      );
      // non è una sfera perfetta: a ogni mezzo giro sobbalza e dondola un filo
      const wobble = Math.sin(s.angle * 0.5 + 0.6) * 0.05 * speed;
      pose.hop = Math.abs(Math.sin(s.angle)) * 0.055 * smooth(0.25, 1, speed);
      pose.stretch =
        1 + squash + (Math.cos(s.angle * 2) * 0.022 - 0.02) * speed;
      heading.setFromAxisAngle(Y, s.yaw);
      lean.setFromAxisAngle(Z, tilt + wobble);
      roll.setFromAxisAngle(X, s.angle + rock - s.lean);
      pose.quaternion.copy(heading).multiply(lean).multiply(roll);
    },
    /** qualcosa si sta ancora muovendo */
    active: () => Math.abs(squash) + Math.abs(rock) + Math.abs(tilt) > 0.002,
    time: () => time,
  };
}
