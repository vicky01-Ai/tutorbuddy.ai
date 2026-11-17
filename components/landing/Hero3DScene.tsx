'use client'

import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'

function checkWebGLSupport(): boolean {
  if (typeof window === 'undefined') return true
  try {
    const canvas = document.createElement('canvas')
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    )
  } catch {
    return false
  }
}

export function Hero3DScene() {
  const containerRef = useRef<HTMLDivElement>(null)
  const [hasWebGL, setHasWebGL] = useState<boolean>(checkWebGLSupport)
  const [reducedMotion] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches
    }
    return false
  })

  useEffect(() => {
    const container = containerRef.current
    if (!container || !hasWebGL) return

    const width = container.clientWidth || 600
    const height = container.clientHeight || 480

    // 2. Check WebGL support
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      })
    } catch {
      requestAnimationFrame(() => setHasWebGL(false))
      return
    }

    renderer.setSize(width, height)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    container.appendChild(renderer.domElement)

    // Scene & Camera
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000)
    camera.position.z = 7

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.9)
    scene.add(ambientLight)

    const dirLight1 = new THREE.DirectionalLight(0x2366f2, 2.5) // Primary Blue light
    dirLight1.position.set(5, 5, 5)
    scene.add(dirLight1)

    const dirLight2 = new THREE.DirectionalLight(0x6b9bff, 1.2) // Soft blue rim
    dirLight2.position.set(-5, -3, 3)
    scene.add(dirLight2)

    // Objects Group
    const group = new THREE.Group()
    scene.add(group)

    // 3D Object 1: Floating Study Book
    const bookGroup = new THREE.Group()

    // Cover (Primary Blue #2366F2)
    const coverGeo = new THREE.BoxGeometry(2.4, 3.2, 0.1)
    const coverMat = new THREE.MeshStandardMaterial({
      color: 0x2366f2,
      roughness: 0.3,
      metalness: 0.1,
    })
    const coverMesh = new THREE.Mesh(coverGeo, coverMat)
    bookGroup.add(coverMesh)

    // Pages (White)
    const pagesGeo = new THREE.BoxGeometry(2.2, 3.0, 0.35)
    const pagesMat = new THREE.MeshStandardMaterial({
      color: 0xfafafa,
      roughness: 0.8,
    })
    const pagesMesh = new THREE.Mesh(pagesGeo, pagesMat)
    pagesMesh.position.z = 0.2
    bookGroup.add(pagesMesh)

    bookGroup.position.set(-0.6, 0.2, 0)
    bookGroup.rotation.set(0.3, -0.4, 0.1)
    group.add(bookGroup)

    // 3D Object 2: Floating Flashcard 1 (Top Right)
    const card1Geo = new THREE.BoxGeometry(1.6, 1.1, 0.04)
    const card1Mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.2,
      metalness: 0.05,
    })
    const card1 = new THREE.Mesh(card1Geo, card1Mat)
    card1.position.set(1.8, 1.4, 0.8)
    card1.rotation.set(-0.2, 0.3, -0.15)
    group.add(card1)

    // 3D Object 3: Floating Flashcard 2 (Bottom Right)
    const card2Geo = new THREE.BoxGeometry(1.4, 1.0, 0.04)
    const card2Mat = new THREE.MeshStandardMaterial({
      color: 0xe2efff, // Primary-50
      roughness: 0.3,
    })
    const card2 = new THREE.Mesh(card2Geo, card2Mat)
    card2.position.set(1.5, -1.2, 0.5)
    card2.rotation.set(0.2, -0.3, 0.2)
    group.add(card2)

    // 3D Object 4: Floating Particles / Stars (Lightweight)
    const isMobile = window.innerWidth < 768
    const particleCount = isMobile ? 35 : 70
    const particleGeo = new THREE.BufferGeometry()
    const particlePositions = new Float32Array(particleCount * 3)

    for (let i = 0; i < particleCount * 3; i += 3) {
      particlePositions[i] = (Math.random() - 0.5) * 10
      particlePositions[i + 1] = (Math.random() - 0.5) * 8
      particlePositions[i + 2] = (Math.random() - 0.5) * 6
    }
    particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3))

    const particleMat = new THREE.PointsMaterial({
      color: 0x6b9bff,
      size: 0.06,
      transparent: true,
      opacity: 0.7,
    })
    const particleCloud = new THREE.Points(particleGeo, particleMat)
    scene.add(particleCloud)

    // Mouse Parallax tracking
    let mouseX = 0
    let mouseY = 0
    let targetX = 0
    let targetY = 0

    const handleMouseMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect()
      mouseX = ((e.clientX - rect.left) / width) * 2 - 1
      mouseY = -(((e.clientY - rect.top) / height) * 2 - 1)
    }

    window.addEventListener('mousemove', handleMouseMove, { passive: true })

    // Animation Loop
    let animId: number
    const startTime = performance.now()

    const animate = () => {
      animId = requestAnimationFrame(animate)

      const elapsedTime = (performance.now() - startTime) / 1000

      // Mouse smoothing
      targetX += (mouseX - targetX) * 0.05
      targetY += (mouseY - targetY) * 0.05

      // Gentle floating levitation
      bookGroup.position.y = 0.2 + Math.sin(elapsedTime * 1.5) * 0.12
      bookGroup.rotation.y = -0.4 + Math.sin(elapsedTime * 0.8) * 0.05 + targetX * 0.3
      bookGroup.rotation.x = 0.3 + targetY * 0.3

      card1.position.y = 1.4 + Math.sin(elapsedTime * 1.8 + 1) * 0.08
      card1.rotation.y = 0.3 + Math.sin(elapsedTime * 1.2) * 0.1 + targetX * 0.4

      card2.position.y = -1.2 + Math.sin(elapsedTime * 1.6 + 2) * 0.1
      card2.rotation.z = 0.2 + Math.cos(elapsedTime * 1.1) * 0.08

      // Slow particle drift
      particleCloud.rotation.y = elapsedTime * 0.03

      renderer.render(scene, camera)
    }

    if (!reducedMotion) {
      animate()
    } else {
      // Static render for reduced motion
      renderer.render(scene, camera)
    }

    // Resize Handler
    const handleResize = () => {
      if (!container) return
      const newW = container.clientWidth
      const newH = container.clientHeight
      camera.aspect = newW / newH
      camera.updateProjectionMatrix()
      renderer.setSize(newW, newH)
    }

    window.addEventListener('resize', handleResize)

    // Cleanup
    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('resize', handleResize)
      if (animId) cancelAnimationFrame(animId)
      if (container && renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
      coverGeo.dispose()
      coverMat.dispose()
      pagesGeo.dispose()
      pagesMat.dispose()
      card1Geo.dispose()
      card1Mat.dispose()
      card2Geo.dispose()
      card2Mat.dispose()
      particleGeo.dispose()
      particleMat.dispose()
      renderer.dispose()
    }
  }, [reducedMotion, hasWebGL])

  // Fallback if WebGL unavailable
  if (!hasWebGL) {
    return (
      <div className="w-full h-full flex items-center justify-center p-8 select-none">
        <div className="w-64 h-80 rounded-2xl bg-primary text-white shadow-2xl p-6 flex flex-col justify-between transform rotate-[-4deg]">
          <span className="font-bold text-xs uppercase tracking-wider text-primary-soft">TutorBuddy AI</span>
          <div className="space-y-1">
            <h4 className="text-xl font-extrabold">Study Guide</h4>
            <p className="text-xs opacity-80">Interactive 3D Study Session</p>
          </div>
          <div className="w-full h-2 bg-white/20 rounded-full" />
        </div>
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      className="w-full h-full min-h-[380px] sm:min-h-[460px] relative pointer-events-none select-none"
      aria-hidden="true"
    />
  )
}
