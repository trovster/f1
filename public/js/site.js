const LAYOUTS_URL = "/data/circuit-layouts.json"
const DEFAULT_GAP = 20
const CANVAS_PADDING = 48

let renderTargets = []
let resizeTimer

function pointToCanvas([x, y], gap) {
    return [(x + 0.5) * gap, (y + 0.5) * gap]
}

function samePoint(a, b) {
    return Array.isArray(a) && Array.isArray(b) && a[0] === b[0] && a[1] === b[1]
}

function prepareCanvas(canvas) {
    const bounds = canvas.getBoundingClientRect()
    const fallbackWidth = Number(canvas.getAttribute("width")) || 1200
    const fallbackHeight = Number(canvas.getAttribute("height")) || 760
    const width = bounds.width || fallbackWidth
    const height = bounds.height || (width / fallbackWidth) * fallbackHeight
    const scale = window.devicePixelRatio || 1
    const context = canvas.getContext("2d")

    if (!context) {
        return
    }

    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)

    context.setTransform(scale, 0, 0, scale, 0, 0)

    return { context, width, height }
}

function drawGrid(context, layout, gap) {
    context.fillStyle = "#d4d4d8"

    for (let y = 0; y < layout.height; y += 1) {
        for (let x = 0; x < layout.width; x += 1) {
            const [cx, cy] = pointToCanvas([x, y], gap)

            context.beginPath()
            context.arc(cx, cy, 1.35, 0, Math.PI * 2)
            context.fill()
        }
    }
}

function traceSegments(context, layout, gap) {
    let currentPoint

    context.beginPath()

    for (const segment of layout.segments) {
        if (!samePoint(currentPoint, segment.from)) {
            context.moveTo(...pointToCanvas(segment.from, gap))
        }

        if (segment.type === "line") {
            context.lineTo(...pointToCanvas(segment.to, gap))
        }

        if (segment.type === "curve") {
            context.quadraticCurveTo(
                ...pointToCanvas(segment.corner, gap),
                ...pointToCanvas(segment.to, gap),
            )
        }

        currentPoint = segment.to
    }
}

function drawTrack(context, layout, gap) {
    context.save()
    context.lineCap = "round"
    context.lineJoin = "round"

    traceSegments(context, layout, gap)
    context.strokeStyle = "#e4e4e7"
    context.lineWidth = layout.thickness + 6
    context.stroke()

    traceSegments(context, layout, gap)
    context.strokeStyle = "#18181b"
    context.lineWidth = layout.thickness
    context.stroke()

    context.restore()
}

function drawStartLine(context, layout, gap) {
    if (!layout.startLine) {
        return
    }

    context.save()
    context.lineCap = "butt"
    context.strokeStyle = "#fafafa"
    context.lineWidth = 2.5
    context.setLineDash([3, 3])
    context.beginPath()
    context.moveTo(...pointToCanvas(layout.startLine.from, gap))
    context.lineTo(...pointToCanvas(layout.startLine.to, gap))
    context.stroke()
    context.restore()
}

function drawCircuit(canvas, layout, globalGrid = {}) {
    const preparedCanvas = prepareCanvas(canvas)

    if (!preparedCanvas) {
        return
    }

    const { context, width, height } = preparedCanvas
    const gap = layout.gap || globalGrid.gap || DEFAULT_GAP
    const worldWidth = layout.width * gap
    const worldHeight = layout.height * gap
    const availableWidth = Math.max(width - CANVAS_PADDING * 2, 1)
    const availableHeight = Math.max(height - CANVAS_PADDING * 2, 1)
    const fitScale = Math.min(availableWidth / worldWidth, availableHeight / worldHeight)
    const offsetX = (width - worldWidth * fitScale) / 2
    const offsetY = (height - worldHeight * fitScale) / 2

    context.clearRect(0, 0, width, height)
    context.fillStyle = "#fafafa"
    context.fillRect(0, 0, width, height)

    context.save()
    context.translate(offsetX, offsetY)
    context.scale(fitScale, fitScale)

    drawGrid(context, layout, gap)
    drawTrack(context, layout, gap)
    drawStartLine(context, layout, gap)

    context.restore()
}

async function loadCircuitLayouts() {
    const response = await fetch(LAYOUTS_URL)

    if (!response.ok) {
        throw new Error(`Unable to load circuit layouts: ${response.status}`)
    }

    return response.json()
}

async function initialiseCircuitLayouts() {
    const canvases = Array.from(document.querySelectorAll("[data-circuit-layout]"))

    if (!canvases.length) {
        return
    }

    try {
        const data = await loadCircuitLayouts()

        renderTargets = canvases
            .map((canvas) => ({
                canvas,
                layout: data.layouts?.[canvas.dataset.circuit],
                grid: data.grid,
            }))
            .filter(({ canvas, layout }) => {
                if (!layout) {
                    canvas.hidden = true
                    return false
                }

                return true
            })

        for (const target of renderTargets) {
            drawCircuit(target.canvas, target.layout, target.grid)
        }
    } catch (error) {
        console.warn(error)
    }
}

window.addEventListener("resize", () => {
    window.clearTimeout(resizeTimer)
    resizeTimer = window.setTimeout(() => {
        for (const target of renderTargets) {
            drawCircuit(target.canvas, target.layout, target.grid)
        }
    }, 150)
})

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialiseCircuitLayouts)
} else {
    initialiseCircuitLayouts()
}
