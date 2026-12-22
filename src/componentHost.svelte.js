import { mount, unmount, untrack } from "svelte";
import Hosted from "./Hosted.svelte";

const SVG_NS = "http://www.w3.org/2000/svg";

/** What a mounted component is currently drawn as. */
class Slot {
	element = $state.raw();
	constructor(element) {
		this.element = element;
	}
}

/**
 * Mounts the components in a draggable's tree (`<NoteWidget />`, as
 * opposed to `<g>`), once each, by path.
 *
 * Dragology rebuilds and rearranges the SVG it draws freely, so a
 * component rendered in place could be destroyed and recreated mid-drag.
 * Instead, each is mounted into a container that we keep for as long as
 * the component lives, and the container is moved into a placeholder
 * wherever the component currently appears.
 */
export class ComponentHost {
	/** @type {Map<string, { container: Element, html: boolean, slot?: Slot, instance?: object }>} */
	#entries = new Map();
	#context;

	constructor(context) {
		this.#context = context;
	}

	#entry(path, html) {
		let entry = this.#entries.get(path);
		if (entry && entry.html !== html) {
			this.#remove(path);
			entry = undefined;
		}
		if (!entry) {
			const container = html
				? document.createElement("div")
				: document.createElementNS(SVG_NS, "g");
			if (html) container.style.display = "contents";
			entry = { container, html };
			this.#entries.set(path, entry);
		}
		return entry;
	}

	#remove(path) {
		const { instance, container } = this.#entries.get(path);
		this.#entries.delete(path);
		if (instance) unmount(instance);
		container.remove();
	}

	/** An attachment for the placeholder where a component appears. */
	placeholder(path, html) {
		return (node) => {
			const { container } = this.#entry(path, html);
			if (container.parentNode !== node) node.append(container);
		};
	}

	/**
	 * Mount and update components to match a drawing. With `keepAbsent`,
	 * ones missing from it stay mounted (out of sight), so a drag preview
	 * that omits one doesn't destroy its state.
	 *
	 * @param {Map<string, import("./internal").HostedComponent>} components
	 * @param {boolean} keepAbsent
	 */
	update(components, keepAbsent) {
		untrack(() => {
			for (const [path, { element, html }] of components) {
				const entry = this.#entry(path, html);
				if (entry.slot && entry.slot.element.type === element.type) {
					entry.slot.element = element;
					continue;
				}
				if (entry.instance) unmount(entry.instance);
				entry.slot = new Slot(element);
				entry.instance = mount(Hosted, {
					target: entry.container,
					props: { slot: entry.slot, html },
					context: this.#context,
				});
			}
			if (keepAbsent) return;
			for (const path of [...this.#entries.keys()]) {
				if (!components.has(path)) this.#remove(path);
			}
		});
	}

	destroy() {
		for (const path of [...this.#entries.keys()]) this.#remove(path);
	}
}
