# Dictionary data provenance and license notice

## KaamelDict

- Dataset: [MahtaFetrat/KaamelDict](https://huggingface.co/datasets/MahtaFetrat/KaamelDict).
- Pinned revision: `1c5a439e831ecbec7e0ea7c79d1c9e22ed67d824`.
- [Exact original CSV](https://huggingface.co/datasets/MahtaFetrat/KaamelDict/resolve/1c5a439e831ecbec7e0ea7c79d1c9e22ed67d824/KaamelDict.csv) (9,519,631 bytes).
- CSV SHA-256: `d5f6982ba93d94d8de19bceac2d0c843857a0b2ea751e9e1c3876fc0514d22c9`.
- [Exact upstream dataset card](https://huggingface.co/datasets/MahtaFetrat/KaamelDict/resolve/1c5a439e831ecbec7e0ea7c79d1c9e22ed67d824/README.md).

The dataset card publicly identifies the combined dataset as GPL, without a specific version, and notes that its constituent sources may have their own licensing obligations. Jafang distributes its transformed dictionary under **GNU GPL version 3** on the basis of that upstream declaration, which does not specify a GPL version. See [the full license text](licenses/GPL-3.0.txt) and [GNU GPL v3](https://www.gnu.org/licenses/gpl-3.0.html), section 14.

This does **not** relicense the original sources, warrant that their rights have been cleared, or remove their separate attribution obligations. Jafang is not affiliated with or endorsed by the dataset authors.

### Credits

Mahta Fetrat Qharabagh, Zahra Dehghanian, and Hamid R. Rabiee. *LLM-Powered Grapheme-to-Phoneme Conversion: Benchmark and Case Study*. ICASSP 2025.

The original dataset's card names these constituent works:
- [G2P](https://github.com/mohamad-hasan-sohan-ajini/G2P)
- [Persian G2P](https://github.com/AzamRabiee/Persian_G2P)
- [PersianG2P](https://github.com/PasaOpasen/PersianG2P)
- [ByT5 G2P](https://arxiv.org/abs/2204.03067)
- [ipa-dict](https://github.com/open-dict-data/ipa-dict), which includes an MIT license and separate source credits
- [Tihu dictionary](https://github.com/tihu-nlp/tihudict)
- [IPA Translator](https://github.com/lotusfa/IPA-Translator)
- [Wiktionary](https://www.wiktionary.org/) ([copyright and attribution terms](https://en.wiktionary.org/wiki/Wiktionary:Copyrights))
- Persian Zaya dictionary ([Peykaregan](https://www.peykaregan.ir/dataset/))
- [Persian Jame Dictionary](https://farhang.apll.ir/) (Academy of Persian Language and Literature)

### Outstanding upstream rights questions

The source card does not provide per-entry source provenance or an explicit GPL version. The Jame Dictionary website displays an all-rights-reserved notice. We could not independently confirm redistribution clearance for every contributor or original source. Public accessibility alone does not establish such clearance. Distribution is based on the KaamelDict authors' own GPL declaration; this is not a representation that the upstream chain of permissions has been independently verified.

If a rights holder identifies an issue, the project should review the affected content and suspend or replace the distribution if necessary. The authors can be contacted using the contact details in the upstream card to clarify licensing and source provenance.

### Corresponding source and modifications

The [pinned original CSV](https://huggingface.co/datasets/MahtaFetrat/KaamelDict/resolve/1c5a439e831ecbec7e0ea7c79d1c9e22ed67d824/KaamelDict.csv), its hash above, and the [Jafang transformation scripts](https://github.com/Saeed-Khamseh/Jafang/tree/main/scripts) provide the preferred source form and reproducible transformation instructions. See the [schema and reproduction instructions](https://github.com/Saeed-Khamseh/Jafang/blob/main/docs/dictionary.md).

Jafang normalizes Persian spelling, separates pronunciation records, removes malformed and duplicate normalized records, preserves available source metadata in the canonical intermediate, derives limited alignment and diacritics using conservative rules, and sorts the compact distribution by reverse pronunciation. No definitions from third-party dictionaries are distributed.

The GPL notice applies to the dictionary data artifact, not a declaration of the license for unrelated original application code. The proposed MIT license for the original application code remains pending owner confirmation.
