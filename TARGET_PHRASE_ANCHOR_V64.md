# Speaky Target Phrase Anchor V6.4

Upgrade from Direct Meaning Contrast V6.3 using the existing admin-only Upgrade lesson action.
Release 000000034 / data target 000000015 on the V6.3 baseline.

- The final panel of every verified visual card teaches the complete target in context, with its exact stored phrase as the separate English caption. Single images also have the exact caption. The original phrase and existing study form remain separate.
- AI must identify the actual positive target panel and certify visible evidence, meaning, comparison and anatomy. Do not relabel an opposite or unrelated image. Independent contrast panels can be reordered without rendering; chronological or composite learning sequences need a correct final panel. Old strips cannot be physically reordered.
- Good existing art is reused. Replacements retain safe old panels where applicable and receive final ordered photo QA. Old descriptors are archived, original assets and content retained; previously reviewed text-only cards need no image review. Unresolved cards remain pending without deleting their original art.
- A new plan/cache namespace prevents old V6.3 approvals from bypassing the anchor review. Old caches remain in the database; they are not automatically treated as V6.4 approvals. An explicit image-provider HTTP 400 stops the run instead of repeating the same failing request. Run Upgrade again after the provider problem is fixed.
- No schema reset, no login or copyright permission change, no transcript/grammar/vocabulary/progress deletion. Member copies continue to use the existing publication synchronization path for approved images.
- Tests simulate AI responses and validate the data flow; actual model visual accuracy and provider availability must still be checked on Railway.
