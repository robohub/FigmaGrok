// src/core/spatial/Quadtree.ts

/** Axis-aligned bounds for spatial queries (scene node AABB). */
export interface NodeBounds {
    x: number
    y: number
    width: number
    height: number
}

export interface QuadTreeNode {
    id: string
    bounds: NodeBounds
}

export class Quadtree {
    private capacity: number;
    private boundary: NodeBounds;
    private nodes: QuadTreeNode[] = [];
    private divided = false;
    private northwest?: Quadtree;
    private northeast?: Quadtree;
    private southwest?: Quadtree;
    private southeast?: Quadtree;

    constructor(boundary: NodeBounds, capacity = 4) {
        this.boundary = boundary;
        this.capacity = capacity;
    }

    insert(node: QuadTreeNode): boolean {
        if (!this.intersects(this.boundary, node.bounds)) return false;

        if (this.nodes.length < this.capacity && !this.divided) {
            this.nodes.push(node);
            return true;
        }

        if (!this.divided) this.subdivide();

        return (
            (this.northwest?.insert(node) ?? false) ||
            (this.northeast?.insert(node) ?? false) ||
            (this.southwest?.insert(node) ?? false) ||
            (this.southeast?.insert(node) ?? false)
        );
    }

    query(range: NodeBounds): string[] {
        const found: string[] = [];
        if (!this.intersects(this.boundary, range)) return found;

        for (const node of this.nodes) {
            if (this.intersects(node.bounds, range)) {
                found.push(node.id);
            }
        }

        if (this.divided) {
            found.push(...this.northwest!.query(range));
            found.push(...this.northeast!.query(range));
            found.push(...this.southwest!.query(range));
            found.push(...this.southeast!.query(range));
        }

        return found;
    }

    private subdivide(): void {
        const { x, y, width, height } = this.boundary;
        const hw = width / 2;
        const hh = height / 2;

        this.northwest = new Quadtree({ x, y, width: hw, height: hh }, this.capacity);
        this.northeast = new Quadtree({ x: x + hw, y, width: hw, height: hh }, this.capacity);
        this.southwest = new Quadtree({ x, y: y + hh, width: hw, height: hh }, this.capacity);
        this.southeast = new Quadtree({ x: x + hw, y: y + hh, width: hw, height: hh }, this.capacity);

        this.divided = true;

        // Re-insert existing nodes
        const oldNodes = [...this.nodes];
        this.nodes = [];
        for (const node of oldNodes) this.insert(node);
    }

    private intersects(a: NodeBounds, b: NodeBounds): boolean {
        return !(
            a.x + a.width < b.x ||
            b.x + b.width < a.x ||
            a.y + a.height < b.y ||
            b.y + b.height < a.y
        );
    }

    clear(): void {
        this.nodes = [];
        this.divided = false;
        this.northwest = this.northeast = this.southwest = this.southeast = undefined;
    }
}