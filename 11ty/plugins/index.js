import { EleventyHtmlBasePlugin } from "@11ty/eleventy"
import { eleventyImageTransformPlugin } from "@11ty/eleventy-img"
import EleventyWebcPlugin from "@11ty/eleventy-plugin-webc"
import site from "../../src/data/site.js"

export default (config) => {
    const plugins = [
        {
            plugin: EleventyHtmlBasePlugin,
            options: {
                // WebC renders nested HTML multiple times, so we keep the base
                // filters but replace the automatic URL transform with an
                // idempotent version below.
                extensions: "",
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
