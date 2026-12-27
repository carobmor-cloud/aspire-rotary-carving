# Rotary Carving for Aspire (3+1 and continuous)

A gadget for **Vectric Aspire 12.5** that cuts 3D STL models on a rotary axis, either 3+1 (turn, lock, cut) or with continuous rotation. It takes the tools from Aspire's tool database, then opens a page in your browser that places the model, calculates, simulates and saves the G-code for grblHAL.

Tested on simulated cuts only so far. Simulate every job, and run it in the air first. No warranty.

## Install

1. Download `Indexed_3plus1_STL.zip` from the [latest release](https://github.com/carobmor-cloud/aspire-rotary-carving/releases/latest) and unzip it.
2. Copy the folder `Indexed_3plus1_STL` into `C:\Users\Public\Documents\Vectric Files\Gadgets\Aspire V12.5\`.
3. Restart Aspire and open it from the **Gadgets** menu.

## Using it

```text
USE
  1. Run the gadget, choose a roughing and a finishing tool, press Continue.
  2. Your web browser opens (Chrome or Edge). Choose the STL and the methods there.
  3. Press Calculate, watch the simulation, read any red warnings.
  4. Save the G-code and open it in ncSender or gSender. No post-processor.

MODELS
  Choose STL file         your own model
  Choose a shape          28 ready-made ones (legs, handles, bats, chess pieces, twists...).
                          Drag the points of the outline, double-click to add one, and add
                          flats, flutes, reeds, ovals or a twist. Save project keeps it all.

EXTRAS
  Clean-up tool           a small tool that only cuts what finishing could not reach
  Thin the posts          the last step, so the part is easy to saw off
  Room round the rotary   (under Machine) checks holder, chuck and tailstock with simple
                          shapes. Measure your own, and fill in each tool's stickout.

METHODS (choose one for roughing and one for finishing)
  3+1, side by side       the part turns to an angle, stops, and is cut like a flat job.
                          Reaches some undercuts. Moves Y.
  Continuous, along part  the tool stays over the axis and runs along the part, which turns
                          a small step between lines. Good for long parts.
  Continuous, spiral      the part keeps turning while the tool creeps along. The rotary makes
                          many turns: if soft limits ($20) are on, the A travel ($133) must
                          allow for it, or be switched off for A.
  Undercuts are left solid by the continuous methods.

MACHINE NEEDED
  X, Y, Z and the rotary must all work in the same job. On a Sienci Vortex that
  means "4th Axis Mode" (closed-loop motor), not "Rotary Mode".
  G-code is always in mm. Continuous moves use G93 (inverse time feed), which grblHAL
  supports. After many turns the program sets the A number back to 0 with G10 L20 at a
  whole turn, so the rotary never spins all the way back.
  If you stop a spiral halfway, set A to 0 again at a whole turn before the next job.

ZERO
  X0  start of the usable stock (Y0 if the rotary lies along Y)
  Y0  exactly over the rotation centre    Z0  the rotation centre (default)
  A0  wherever you clamped the stock; for square stock, one face level and up

FIRST RUN - DO NOT SKIP
  1. Jog A to +90. With the rotary along X the top of the stock must turn towards Y-
     (along Y: towards X-). If not, tick "Reverse rotation" under Machine.
  2. Run the program in the air, well above the stock.
  3. Cut a small lopsided test piece in foam or scrap.
  Clamps, the machine and the way to the tool changer are NOT checked for collisions.

TAPERED TOOLS
  "Taper per side" is the angle of one side from the centre line. Check it and the tip
  radius against the maker's data. If the real tool is fatter than entered, it will gouge.
```

## Changing it

The page is built from the files in `app`. Run `python3 app/build.py` from this folder to make `Indexed_3plus1_STL/App.htm` again.

Not made or supported by Vectric.
