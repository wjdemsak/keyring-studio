# keyring-studio

A design studio for a puffy, graffiti-shaped key ring. Pick a shape, material, colorway, charm and engraving, and the 3D preview updates at once. Drag the preview to turn it.

It is a static page with no build step, no backend and no dependencies. Open `index.html` in a browser, or serve the folder from any static host. The preview needs WebGL 2.

- `index.html`, `styles.css`: the page
- `app.js`: the options, engraving layout and controls. Add a shape or colorway to its table and the control appears by itself.
- `geometry.js`: inflates a silhouette into a 3D body, and builds the hardware and charms
- `renderer.js`: the studio lighting, the material shaders and the shadows
- `fonts/`: Instrument Sans (interface) and Bagel Fat One (engraving), both under the SIL Open Font License
