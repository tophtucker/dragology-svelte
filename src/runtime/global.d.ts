// Upstream's DragSpecTreeView.tsx uses the global `React` namespace that
// @types/react declares.
import type { ReactNode as Node } from "./index";
declare global {
	namespace React {
		type ReactNode = Node;
	}
}
