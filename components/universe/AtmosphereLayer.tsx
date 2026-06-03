"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { camera as cam } from "@/lib/universe/camera";

export default function AtmosphereLayer() {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      60,
      mount.clientWidth / mount.clientHeight,
      0.1,
      2000,
    );
    camera.position.z = 600;

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    mount.appendChild(renderer.domElement);

    // Starfield: 2000 points across a deep volume.
    const starCount = 2000;
    const positions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 2400;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 1600;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 1200;
    }
    const starGeom = new THREE.BufferGeometry();
    starGeom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xaeb8ff,
      size: 1.6,
      transparent: true,
      opacity: 0.9,
      sizeAttenuation: true,
    });
    const stars = new THREE.Points(starGeom, starMat);
    scene.add(stars);

    // Soft nebula sprites built from a radial-gradient canvas texture.
    const grad = document.createElement("canvas");
    grad.width = grad.height = 256;
    const gctx = grad.getContext("2d")!;
    const g = gctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, "rgba(91,108,255,0.55)");
    g.addColorStop(1, "rgba(91,108,255,0)");
    gctx.fillStyle = g;
    gctx.fillRect(0, 0, 256, 256);
    const nebTex = new THREE.CanvasTexture(grad);
    const nebMat = new THREE.SpriteMaterial({
      map: nebTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const nebulae: THREE.Sprite[] = [];
    const hues = [0x5b6cff, 0x7c5bff, 0x39d3ff];
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Sprite(nebMat.clone());
      (s.material as THREE.SpriteMaterial).color = new THREE.Color(hues[i]);
      s.position.set((i - 1) * 500, (i % 2 ? 1 : -1) * 250, -300);
      s.scale.set(900, 900, 1);
      scene.add(s);
      nebulae.push(s);
    }

    let raf = 0;
    const render = () => {
      // Parallax: nudge the camera toward the graph's pan, scaled down.
      camera.position.x += (-cam.x * 0.05 - camera.position.x) * 0.05;
      camera.position.y += (cam.y * 0.05 - camera.position.y) * 0.05;
      stars.rotation.y += 0.0004;
      stars.rotation.x += 0.0001;
      renderer.render(scene, camera);
      raf = requestAnimationFrame(render);
    };
    render();

    const onResize = () => {
      camera.aspect = mount.clientWidth / mount.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(mount.clientWidth, mount.clientHeight);
    };
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
      starGeom.dispose();
      starMat.dispose();
      mount.removeChild(renderer.domElement);
    };
  }, []);

  return <div ref={mountRef} className="fixed inset-0 -z-10" />;
}
