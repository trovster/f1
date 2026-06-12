export default (api) => {
    return api
        .getFilteredByGlob("src/tracks/*.md")
        .filter((track) => track?.url && track?.data?.title)
        .sort((a, b) => {
            return a.data.title.localeCompare(b.data.title)
        })
}
