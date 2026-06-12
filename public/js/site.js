const LAYOUTS_BASE_URL = "/data/circuit-layouts/"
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

function getLayoutBounds(layout, gap) {
    const points = layout.segments.flatMap((segment) => {
        const segmentPoints = [segment.from, segment.to]

        if (segment.corner) {
            segmentPoints.push(segment.corner)
        }

        return segmentPoints
    })

    if (layout.startLine) {
        points.push(layout.startLine.from, layout.startLine.to)
    }

    if (!points.length) {
        return
    }

    const canvasPoints = points.map((point) => pointToCanvas(point, gap))
    const xs = canvasPoints.map(([x]) => x)
    const ys = canvasPoints.map(([, y]) => y)
    const strokePadding = (layout.thickness || 1) + 12
    const x = Math.min(...xs) - strokePadding
    const y = Math.min(...ys) - strokePadding
    const width = Math.max(...xs) - Math.min(...xs) + strokePadding * 2
    const height = Math.max(...ys) - Math.min(...ys) + strokePadding * 2

    return { x, y, width, height }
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
    const bounds = getLayoutBounds(layout, gap)

    if (!bounds) {
        canvas.hidden = true
        return
    }

    const availableWidth = Math.max(width - CANVAS_PADDING * 2, 1)
    const availableHeight = Math.max(height - CANVAS_PADDING * 2, 1)
    const fitScale = Math.min(availableWidth / bounds.width, availableHeight / bounds.height)
    const offsetX = width / 2 - (bounds.x + bounds.width / 2) * fitScale
    const offsetY = height / 2 - (bounds.y + bounds.height / 2) * fitScale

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

async function loadCircuitLayout(slug) {
    const response = await fetch(`${LAYOUTS_BASE_URL}${slug}.json`)

    if (!response.ok) {
        throw new Error(`Unable to load circuit layout "${slug}": ${response.status}`)
    }

    return response.json()
}

async function initialiseCircuitLayouts() {
    const canvases = Array.from(document.querySelectorAll("[data-circuit-layout]"))

    if (!canvases.length) {
        return
    }

    try {
        renderTargets = (
            await Promise.all(
                canvases.map(async (canvas) => {
                    try {
                        const data = await loadCircuitLayout(canvas.dataset.circuit)

                        return {
                            canvas,
                            layout: data.enabled === false ? undefined : data.layout,
                            grid: data.grid,
                        }
                    } catch (error) {
                        console.warn(error)

                        return { canvas }
                    }
                }),
            )
        )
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
