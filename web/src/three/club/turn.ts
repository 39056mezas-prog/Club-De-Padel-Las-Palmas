/** The little demo that shows the map turns: the hand on the page writes the angle, the 3D map reads it every frame.
    Not in the store, because it changes 60 times a second and nothing has to re-render. */
export const turn = { offset: 0 };
/** How far the map turns for each pixel dragged; the hand uses the same number, so both move together. */
export const RAD_PER_PX = 0.006;
