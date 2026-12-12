// One competition configuration. Comparison speeds are provided by the QA entry only.
export function songxi01(forwardSpeed) {
    if (!Number.isFinite(forwardSpeed) || forwardSpeed <= 0) {
        throw new RangeError('Expected a positive rally no-load speed in m/s');
    }
    return Object.freeze({ id: 'songxi-01', name: '松溪 01', forwardSpeed });
}
