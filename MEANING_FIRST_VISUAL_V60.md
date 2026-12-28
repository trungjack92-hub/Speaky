# Meaning-First Visual Building V6.0

Requires Vocabulary Extraction V5.3; release target 000000030, data target 000000013.

The admin's existing Upgrade Lesson job now reviews visual meaning and anatomy.
Concrete units can have one clear landscape image. Abstract concepts use two
or more separate related panels (contrast, cause/effect, before/after), and
composite concepts use two to four meaningful panels. If no faithful visual is
available the card is text-only, never removed from vocabulary. Generic chat
photos no longer satisfy the review criteria. Actual old panels are submitted
individually for review; clear valid art is kept, only rejected art replaced.
The new generator creates related panels together to improve consistency.

Every newly generated image set must receive affirmative semantic, anatomy and
comparison checks on the actual cropped panels before attaching. Extra hands,
detached limbs, incoherent joints, implausible fingers and generic dialogue
are explicit rejection criteria. Failed/uncertain checks never overwrite the
existing active image. Explicitly rejected temporary sheets are discarded;
unconfirmed QA sheets are cached for retry without a second generation.
Image-generation and vision QA are probabilistic, not a guarantee of perfect
anatomy or interpretation. A manual upgrade can incur AI review/generation fees.

Before the first V6 upgrade, preserve lesson/publication JSON in the existing
backup table under a separate version. When replacing art, archive the prior
descriptor; original image blobs are never deleted. New image assets use the
existing protected image route and asset table. Quality-approved exact sets
are reused; legacy generic art is not silently reused. All normal vocabulary,
grammar, caption, timing, user, role and copyright rules remain unchanged.
Member views do not expose old archived visual descriptors.

The footer and study layout remain unchanged; multi-panel abstract cards have
separate horizontal frames, glosses and directional arrows. Old source phrase
is retained; for the exact fragment "straightforward a conversation" its
optional study form is "a straightforward conversation".

Tests use simulated AI responses and synthetic image sheets for rejection,
atomic replacement, preservation, QA retry, valid-art retention and text-only
fallback. Not a live Railway or real-image anatomy evaluation.
