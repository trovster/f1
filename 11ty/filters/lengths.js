function formatDistance(value, unit) {
    const number = Number(value)

    if (!Number.isFinite(number)) {
        return ""
    }

    return `${number.toFixed(3)} ${unit}`
}

const lengths = {
    lengthKm: (metres) => formatDistance(Number(metres) / 1000, "km"),
    lengthMiles: (metres) => formatDistance((Number(metres) / 1000) * 0.621371, "mi"),
}

export default lengths
