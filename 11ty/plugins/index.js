import { HtmlBasePlugin } from "@11ty/eleventy"
import { eleventyImageTransformPlugin } from "@11ty/eleventy-img"
import EleventyWebcPlugin from "@11ty/eleventy-plugin-webc"
import site from "../../src/data/site.js"

export default (config) => {
    const plugins = [
        {
            plugin: HtmlBasePlugin,
            options: {
                baseHref: config.pathPrefix,
                extensions: "html",
            },
        },
        {
            plugin: EleventyWebcPlugin,
            options: {
                components: [`${config.dir.input}/components/**/*.webc`],
            },
        },
        {
            plugin: eleventyImageTransformPlugin,
            options: {
                htmlOptions: {
                    imgAttributes: {
                        loading: "lazy",
                        decoding: "async",
                    },
                    pictureAttributes: {},
                },
            },
        },
    ]

    for (const plugin of plugins) {
        config.addPlugin(plugin.plugin, plugin.options)
    }
}
