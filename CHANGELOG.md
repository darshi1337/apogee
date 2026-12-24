# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/).

## [0.3.1](https://github.com/darshi1337/apogee/compare/v0.3.0...v0.3.1) (2026-12-24)


### Added

* Add config download and trim settings copy ([#551](https://github.com/darshi1337/apogee/issues/551)) ([2c69014](https://github.com/darshi1337/apogee/commit/2c69014c71d9c171d63455dc32d3ab16d3ab4abd))
* Add extract-only copy-text action ([#414](https://github.com/darshi1337/apogee/issues/414)) ([#449](https://github.com/darshi1337/apogee/issues/449)) ([001c4bd](https://github.com/darshi1337/apogee/commit/001c4bd16d7364acb32e9a1526170b97060301d0))
* Add local audio/video transcription with speaker diarization and fail-closed limits ([#440](https://github.com/darshi1337/apogee/issues/440)) ([de87a61](https://github.com/darshi1337/apogee/commit/de87a61be7c083314fdb06b413623ef37fd3184b))
* Add podcast and RSS/Atom feed extraction with transcript preference ([#439](https://github.com/darshi1337/apogee/issues/439)) ([01b30d4](https://github.com/darshi1337/apogee/commit/01b30d4049063bf631f496e1365f7eee307bf49e))
* Add RTL summary languages ([#622](https://github.com/darshi1337/apogee/issues/622)) ([8afc5e4](https://github.com/darshi1337/apogee/commit/8afc5e4f5f1fc1a40bd4413d73e1cbe25381c42b))
* Add shared remote client and opt-in setup (stage A) ([#606](https://github.com/darshi1337/apogee/issues/606)) ([bde073d](https://github.com/darshi1337/apogee/commit/bde073da029f68ff97ea81eb2fef64133b6169f4))
* Add video slides, embedded media detection, and social video handling ([#441](https://github.com/darshi1337/apogee/issues/441)) ([adec23a](https://github.com/darshi1337/apogee/commit/adec23a6665dbf74ffebd1bab63e6d6cbf40a8ee))
* Auto-sync readme contributors wall with scheduled workflow ([62e1cff](https://github.com/darshi1337/apogee/commit/62e1cff94da2285ae0f24619fc27cfb3e961f855))
* Effective-config view with keys hidden ([#461](https://github.com/darshi1337/apogee/issues/461)) ([ebceca6](https://github.com/darshi1337/apogee/commit/ebceca6cf9d39aa5827bb1f3f39ba8168c6d1e85))
* Enable opt-in remote Summary and Ask (B1) ([#617](https://github.com/darshi1337/apogee/issues/617)) ([bb219ba](https://github.com/darshi1337/apogee/commit/bb219baa7c049d6c36bf36c3545bd59d85b27414))
* Enable remote background summaries, multi-tab synthesis and follow-up questions (B2) ([#664](https://github.com/darshi1337/apogee/issues/664)) ([c072a80](https://github.com/darshi1337/apogee/commit/c072a800c885d330919f182e6526185daf8aaad4))
* Implement idle unload for main model ([#699](https://github.com/darshi1337/apogee/issues/699)) ([8e0990e](https://github.com/darshi1337/apogee/commit/8e0990e50d9944896f30d773c480c7ad540a4c12))
* Implement timestamp linking and seeking for video content ([#817](https://github.com/darshi1337/apogee/issues/817)) ([0a9f1b2](https://github.com/darshi1337/apogee/commit/0a9f1b2204f893503c29f2074234754379c9abec))
* Locale catalog check in CI plus shared glossary ([#465](https://github.com/darshi1337/apogee/issues/465)) ([6f5cb78](https://github.com/darshi1337/apogee/commit/6f5cb7840d12723ff440d7bc7dc089f79deddde6))
* Provider fallback chain across engines ([#459](https://github.com/darshi1337/apogee/issues/459)) ([1a2f83b](https://github.com/darshi1337/apogee/commit/1a2f83b3dc02689366b5ae5165ec04e8f2e741db))
* Rules-based engine selection by input kind and context size ([#437](https://github.com/darshi1337/apogee/issues/437)) ([#482](https://github.com/darshi1337/apogee/issues/482)) ([f42ec94](https://github.com/darshi1337/apogee/commit/f42ec94b8455c85295f4ab6dd478d283f868cd1d))
* Show stage progress and elapsed time in run metrics ([#442](https://github.com/darshi1337/apogee/issues/442)) ([b28a74f](https://github.com/darshi1337/apogee/commit/b28a74f14137d83c31ccaadab925d6b10be93866))
* **storage:** Cache downloaded direct media with TTL and size cap ([#868](https://github.com/darshi1337/apogee/issues/868)) ([874a4e7](https://github.com/darshi1337/apogee/commit/874a4e75a96ed3a197cdec9bcce0122c30a13bf2))
* Summaries expire after 30 days and identical content reuses saved summaries ([#862](https://github.com/darshi1337/apogee/issues/862)) ([#872](https://github.com/darshi1337/apogee/issues/872)) ([bcb752e](https://github.com/darshi1337/apogee/commit/bcb752e396f300e4e0ebcde8c7f2a30412f7723f))
* Support multiple llama-server models in router mode ([#618](https://github.com/darshi1337/apogee/issues/618)) ([101c06c](https://github.com/darshi1337/apogee/commit/101c06c0906f39b80ee662a9a5bc26cc0b14eb88))
* **ui:** Add post-save review prompt ([#820](https://github.com/darshi1337/apogee/issues/820)) ([e9a5d0d](https://github.com/darshi1337/apogee/commit/e9a5d0d43cffaf8a7114cda7c37b5c9d511c9e54))


### Fixed

* **a11y:** Add focus-visible rings to the home action and chip buttons ([#653](https://github.com/darshi1337/apogee/issues/653)) ([be7f4df](https://github.com/darshi1337/apogee/commit/be7f4df5506d614507ef3fdfacd32446e9a4f5d9))
* Add maxlength to llamaModelInput from MODEL_NAME_MAX_CHARS ([#339](https://github.com/darshi1337/apogee/issues/339)) ([1a88d72](https://github.com/darshi1337/apogee/commit/1a88d72535ebfb872fe05c7129268f46299b4a51))
* Address review on [#383](https://github.com/darshi1337/apogee/issues/383) - helper body test, placement, privacy box ([db7e532](https://github.com/darshi1337/apogee/commit/db7e532aa78e6e800eb23e753eae02477dd9e4fd))
* Announce clear cached data success ([#809](https://github.com/darshi1337/apogee/issues/809)) ([#810](https://github.com/darshi1337/apogee/issues/810)) ([005d148](https://github.com/darshi1337/apogee/commit/005d14896fd7446caf8fa527e7303649a6eb061e))
* Apply focus keyword to discussion summaries ([c9331f3](https://github.com/darshi1337/apogee/commit/c9331f30f51d799660fb42a96f7ec1f13a8afe38))
* Apply focus keyword to discussion summaries ([8c10805](https://github.com/darshi1337/apogee/commit/8c1080558a567441117d09b82a02f113bb883cd4))
* Avoid rescheduling stream cleanup on every chunk ([#640](https://github.com/darshi1337/apogee/issues/640)) ([#677](https://github.com/darshi1337/apogee/issues/677)) ([5f9e3ca](https://github.com/darshi1337/apogee/commit/5f9e3cabaf60a0b8f0df9ea61a35bece13791ac6))
* **background:** Broadcast terminal error on early remote suggestion failures ([#807](https://github.com/darshi1337/apogee/issues/807)) ([#812](https://github.com/darshi1337/apogee/issues/812)) ([1bde0fb](https://github.com/darshi1337/apogee/commit/1bde0fbfa1783fe94cb5b45ef49f60fce7921cfd))
* **background:** Cancel offscreen stream when relay popup disconnects ([9c04f91](https://github.com/darshi1337/apogee/commit/9c04f913651d1e72b7598257ee1954e59c13dafb))
* **background:** Cancel offscreen stream when relay popup disconnects ([6645c5f](https://github.com/darshi1337/apogee/commit/6645c5f2c22a441cd3f2b6e832e4c00ddbc3527f))
* **background:** Keep the summary when the content cache write fails ([#495](https://github.com/darshi1337/apogee/issues/495)) ([#524](https://github.com/darshi1337/apogee/issues/524)) ([4ebfb02](https://github.com/darshi1337/apogee/commit/4ebfb02fae6941b5f54ace3a58bdf9d3f6d74600))
* Bump actions/dependency-review-action ([#730](https://github.com/darshi1337/apogee/issues/730)) ([400fec8](https://github.com/darshi1337/apogee/commit/400fec89e33e51bb79713cd20fa71640b04992ce))
* Bump actions/setup-node ([#790](https://github.com/darshi1337/apogee/issues/790)) ([56374cb](https://github.com/darshi1337/apogee/commit/56374cbe676218ed8cbc942f670aff2e105eacc9))
* Bump actions/upload-pages-artifact ([#874](https://github.com/darshi1337/apogee/issues/874)) ([5cfed29](https://github.com/darshi1337/apogee/commit/5cfed298927379abe4ce75dab3985ba25584fc7c))
* Bump addons-linter ([#741](https://github.com/darshi1337/apogee/issues/741)) ([5b43435](https://github.com/darshi1337/apogee/commit/5b4343570e5d301488447cfc50f173600a57e6d7))
* Bump addons-linter ([#782](https://github.com/darshi1337/apogee/issues/782)) ([f537c4d](https://github.com/darshi1337/apogee/commit/f537c4d1526ef0c0f0edc90d5c375b756721240d))
* Bump cross-spawn to 7.1.2 (Dependabot [#45](https://github.com/darshi1337/apogee/issues/45)) ([#760](https://github.com/darshi1337/apogee/issues/760)) ([112954d](https://github.com/darshi1337/apogee/commit/112954d0043fcff8479b4d437f0ef0989fd910bf))
* Bump eslint-config-prettier ([#759](https://github.com/darshi1337/apogee/issues/759)) ([4f84bbd](https://github.com/darshi1337/apogee/commit/4f84bbd1fca26d2460f07b7707634e92b030dc0b))
* Bump eslint-config-prettier ([#821](https://github.com/darshi1337/apogee/issues/821)) ([4603abe](https://github.com/darshi1337/apogee/commit/4603abe6531dbc3686ff7e15bc67037d7b728cdb))
* Bump globals in /apogee-extension in the npm-minor-patch group ([#789](https://github.com/darshi1337/apogee/issues/789)) ([1c5efab](https://github.com/darshi1337/apogee/commit/1c5efabddc1df86fbcfbd991f2c1c261b9c8da3b))
* Bump googleapis/release-please-action ([#822](https://github.com/darshi1337/apogee/issues/822)) ([1888869](https://github.com/darshi1337/apogee/commit/18888690d992e5d0ee542fcd742e8b5c7cd6eeda))
* Bump minimatch to 11.0.10 (Dependabot [#47](https://github.com/darshi1337/apogee/issues/47)) ([#762](https://github.com/darshi1337/apogee/issues/762)) ([f37914e](https://github.com/darshi1337/apogee/commit/f37914e66ae2dcdc58c8b339705292c91ca59c9e))
* Bump node-forge from 1.4.2 to 1.4.3 in /apogee-extension ([#658](https://github.com/darshi1337/apogee/issues/658)) ([4912091](https://github.com/darshi1337/apogee/commit/49120915864f8dc6400ddd1a5496637fe6b453e2))
* Bump node-forge to 1.4.4 (Dependabot [#48](https://github.com/darshi1337/apogee/issues/48)) ([#771](https://github.com/darshi1337/apogee/issues/771)) ([b7a3d91](https://github.com/darshi1337/apogee/commit/b7a3d917e8bcf17667e7fc8d7293dc7adbf36729))
* Bump ossf/scorecard-action ([#738](https://github.com/darshi1337/apogee/issues/738)) ([67c283b](https://github.com/darshi1337/apogee/commit/67c283b7738a35436db57126de04e0ed8c7cbe33))
* Bump prettier in /apogee-extension in the npm-minor-patch group ([#705](https://github.com/darshi1337/apogee/issues/705)) ([ea29ed5](https://github.com/darshi1337/apogee/commit/ea29ed5d71c845e5b6e8dffe250e73f3a007b231))
* Bump prettier in /apogee-extension in the npm-minor-patch group ([#709](https://github.com/darshi1337/apogee/issues/709)) ([ad8c66e](https://github.com/darshi1337/apogee/commit/ad8c66e2094d31ea8943031600bee27fbb3fe420))
* Bump prettier in /apogee-extension in the npm-minor-patch group ([#835](https://github.com/darshi1337/apogee/issues/835)) ([ddc4985](https://github.com/darshi1337/apogee/commit/ddc4985f432553f5de84b1fead151795658a18ea))
* Bump reviewdog/action-actionlint ([#635](https://github.com/darshi1337/apogee/issues/635)) ([196c028](https://github.com/darshi1337/apogee/commit/196c02841d16b87b59ccf6b2957ca5b2fcb45699))
* Bump reviewdog/action-actionlint ([#676](https://github.com/darshi1337/apogee/issues/676)) ([f9b8e87](https://github.com/darshi1337/apogee/commit/f9b8e87d40db6ebd4e18b19a41511d47621259f6))
* Bump reviewdog/action-actionlint ([#683](https://github.com/darshi1337/apogee/issues/683)) ([431bdcc](https://github.com/darshi1337/apogee/commit/431bdcc8094ee024e71f7421204b5792dfd1dffd))
* Bump reviewdog/action-actionlint ([#697](https://github.com/darshi1337/apogee/issues/697)) ([7fcc205](https://github.com/darshi1337/apogee/commit/7fcc205db1c4d60939dfc093c873e65821a1a034))
* Bump reviewdog/action-actionlint ([#710](https://github.com/darshi1337/apogee/issues/710)) ([120264b](https://github.com/darshi1337/apogee/commit/120264bcb5e71de0411597a95f61fdf0156fd47e))
* Bump reviewdog/action-actionlint ([#799](https://github.com/darshi1337/apogee/issues/799)) ([d026aa5](https://github.com/darshi1337/apogee/commit/d026aa55dad1764d56052d23071b67858f2726b3))
* Bump reviewdog/action-actionlint ([#867](https://github.com/darshi1337/apogee/issues/867)) ([dd0a6a0](https://github.com/darshi1337/apogee/commit/dd0a6a0e7c3e41ddd0305a6677ee9557244ecbfb))
* Bump the github-actions group with 2 updates ([#648](https://github.com/darshi1337/apogee/issues/648)) ([a227211](https://github.com/darshi1337/apogee/commit/a22721156dd4fd30e194ec650fbaf66c9098d4c4))
* Bump the github-actions group with 3 updates ([#657](https://github.com/darshi1337/apogee/issues/657)) ([c10b7cb](https://github.com/darshi1337/apogee/commit/c10b7cb8fe64769f3a845064ef747a53702c5aa7))
* Bump the github-actions group with 3 updates ([#756](https://github.com/darshi1337/apogee/issues/756)) ([c6ec0bd](https://github.com/darshi1337/apogee/commit/c6ec0bd0024d7172b15341fae2ca7a1777c3390c))
* Bump the github-actions group with 3 updates ([#766](https://github.com/darshi1337/apogee/issues/766)) ([036a8e6](https://github.com/darshi1337/apogee/commit/036a8e671ff03d53a33d09e3138b19c9780b26f3))
* Bump the github-actions group with 3 updates ([#836](https://github.com/darshi1337/apogee/issues/836)) ([c53be27](https://github.com/darshi1337/apogee/commit/c53be27f08563501dde2d85a362a0f8fa96e19cc))
* Bump the github-actions group with 3 updates ([#871](https://github.com/darshi1337/apogee/issues/871)) ([7933bd7](https://github.com/darshi1337/apogee/commit/7933bd7b46dcb482990034725cc35056db717f00))
* Bump the npm-minor-patch group in /apogee-extension with 2 updates ([#684](https://github.com/darshi1337/apogee/issues/684)) ([66159e1](https://github.com/darshi1337/apogee/commit/66159e1cdc0456b2c7ad5f17ff149b27d10ba14b))
* Bump the npm-minor-patch group in /apogee-extension with 2 updates ([#719](https://github.com/darshi1337/apogee/issues/719)) ([fd83af0](https://github.com/darshi1337/apogee/commit/fd83af07e38e0e462d61ffb3bd3643eb22cd8bd9))
* Bump the npm-minor-patch group in /apogee-extension with 2 updates ([#846](https://github.com/darshi1337/apogee/issues/846)) ([dd4d667](https://github.com/darshi1337/apogee/commit/dd4d6672903f500ce976e6d2dd7a1252cab46189))
* Bump the npm-minor-patch group in /apogee-extension with 3 updates ([#780](https://github.com/darshi1337/apogee/issues/780)) ([e065125](https://github.com/darshi1337/apogee/commit/e06512547d2b41778bf8aa742bb988832494635f))
* Bump the npm-minor-patch group in /apogee-extension with 3 updates ([#866](https://github.com/darshi1337/apogee/issues/866)) ([8a31036](https://github.com/darshi1337/apogee/commit/8a31036727cbfdcf42d0c59059f7241cefd65480))
* Bump the npm-minor-patch group in /apogee-extension with 4 updates ([#646](https://github.com/darshi1337/apogee/issues/646)) ([a25db52](https://github.com/darshi1337/apogee/commit/a25db521c8567b50a152a374efad2d72fe8cff76))
* Bump vite in /apogee-extension in the npm-minor-patch group ([#675](https://github.com/darshi1337/apogee/issues/675)) ([313e4bd](https://github.com/darshi1337/apogee/commit/313e4bd4b40103e3ff9a95cfc7c2528d08555923))
* Bump vite in /apogee-extension in the npm-minor-patch group ([#775](https://github.com/darshi1337/apogee/issues/775)) ([aa7e052](https://github.com/darshi1337/apogee/commit/aa7e052aed958b2b59c377566defc42dc38a0693))
* Bump vite in /apogee-extension in the npm-minor-patch group ([#800](https://github.com/darshi1337/apogee/issues/800)) ([fae5e9a](https://github.com/darshi1337/apogee/commit/fae5e9a7861d0ea3953bb9ac19fdea445dfad87a))
* Bump web-ext in /apogee-extension in the npm-minor-patch group ([#798](https://github.com/darshi1337/apogee/issues/798)) ([00c2432](https://github.com/darshi1337/apogee/commit/00c2432e57addf97f140ced8fa190d1c2244bd6a))
* Bump zizmorcore/zizmor-action ([#647](https://github.com/darshi1337/apogee/issues/647)) ([2b9d65f](https://github.com/darshi1337/apogee/commit/2b9d65f7d3636afd9cbf2ed251a164e76db95a3d))
* Cache past summary search inputs and scope embeddings ([#731](https://github.com/darshi1337/apogee/issues/731)) ([a5bd03c](https://github.com/darshi1337/apogee/commit/a5bd03c28af19169548fb27347dfec91d7949cab))
* Cap selected text at the pasted-text ceiling ([#471](https://github.com/darshi1337/apogee/issues/471)) ([#481](https://github.com/darshi1337/apogee/issues/481)) ([965f5d6](https://github.com/darshi1337/apogee/commit/965f5d6e6a8c13704eb94d53c92549bd62ac63ae))
* **ci:** Check the starred list for the PR author in the star gate ([#702](https://github.com/darshi1337/apogee/issues/702)) ([2c4a96c](https://github.com/darshi1337/apogee/commit/2c4a96ca3f4f8fa57aacab6ea214ffdc0c15a163))
* Clamp sub-minute STREAM_CLEANUP alarm delays to Chrome's minimum ([#447](https://github.com/darshi1337/apogee/issues/447)) ([07fa5f5](https://github.com/darshi1337/apogee/commit/07fa5f51db1dce8d70fecbc14dc1644ec205bbc6))
* Clear a stale focus keyword on a fresh open on a new page ([#413](https://github.com/darshi1337/apogee/issues/413)) ([#446](https://github.com/darshi1337/apogee/issues/446)) ([cb26b44](https://github.com/darshi1337/apogee/commit/cb26b44f836b7f2116d7cc49ba388abf3493577c))
* **deps:** Override minimatch to 11.0.4 for GHSA-g3hv-75wg-m249 ([#603](https://github.com/darshi1337/apogee/issues/603)) ([3924ebf](https://github.com/darshi1337/apogee/commit/3924ebf9eb33471946f4f91584e5bed42c478d69))
* **devcontainer:** Use array form for postCreateCommand ([#694](https://github.com/darshi1337/apogee/issues/694)) ([de47a0c](https://github.com/darshi1337/apogee/commit/de47a0c4f7508e698b25cad9cf90091ad145102f))
* Disconnect offscreen ports on cancel via shared helper ([ea6a38a](https://github.com/darshi1337/apogee/commit/ea6a38abb5e8ad825c2ff98f537313506455a35f))
* Disconnect offscreen ports on cancel via shared helper ([7e43a98](https://github.com/darshi1337/apogee/commit/7e43a9847adbc028a3faed74d59810e517430461))
* Disconnect unknown service-worker ports ([9bfb8b9](https://github.com/darshi1337/apogee/commit/9bfb8b93fd3ae5551a2affb72ad1eecbb09b5360))
* Do not read the single-tab prompts key when restoring a multi-tab summary ([#494](https://github.com/darshi1337/apogee/issues/494)) ([d08f872](https://github.com/darshi1337/apogee/commit/d08f8724ca8417635e710698ae78aa853c10c3ee))
* Empty multi-tab short-circuits with nothing-to-summarize ([#468](https://github.com/darshi1337/apogee/issues/468)) ([163e47b](https://github.com/darshi1337/apogee/commit/163e47b09309a272ed0a0722d6c11657a54780d9))
* Empty multi-tab short-circuits with nothing-to-summarize ([#468](https://github.com/darshi1337/apogee/issues/468)) ([ec7c36e](https://github.com/darshi1337/apogee/commit/ec7c36ee2340ffd16861bed887cc7427387099a0))
* End stream on settings-load failure ([#466](https://github.com/darshi1337/apogee/issues/466)) ([#474](https://github.com/darshi1337/apogee/issues/474)) ([6a245b4](https://github.com/darshi1337/apogee/commit/6a245b4a4d2f7e2af5be36ed9c4bb3fca2f8a434))
* Evict pending finalizes without timestamp and document lazy TTL ([#342](https://github.com/darshi1337/apogee/issues/342)) ([e3b89c3](https://github.com/darshi1337/apogee/commit/e3b89c3371f5bbdfaf0d82a338a20baa54c77782))
* Expire stream subscribers on cleanup ([cdf59ee](https://github.com/darshi1337/apogee/commit/cdf59ee98fd8f79026f49498a48ac62acf99cadc))
* Expire stream subscribers on cleanup ([#386](https://github.com/darshi1337/apogee/issues/386)) ([fa56fae](https://github.com/darshi1337/apogee/commit/fa56fae2edadbdb4863da8068bd5e8f312a2dde1))
* **extract:** Respect custom PDF text limits ([#841](https://github.com/darshi1337/apogee/issues/841)) ([ed0b751](https://github.com/darshi1337/apogee/commit/ed0b751af7d1a6c1902a08871842df12d1b04818))
* Finish each stream once ([#628](https://github.com/darshi1337/apogee/issues/628)) ([#649](https://github.com/darshi1337/apogee/issues/649)) ([eb35057](https://github.com/darshi1337/apogee/commit/eb35057c862658ccbc532a74446043bbdc7fdd9b))
* Force 2x2 chip grid in side panel ([#889](https://github.com/darshi1337/apogee/issues/889)) ([83370f3](https://github.com/darshi1337/apogee/commit/83370f3386bccc614af5130663b6c4fae688a54d))
* Gate focus keyword on page-type support ([#319](https://github.com/darshi1337/apogee/issues/319)) ([04292e9](https://github.com/darshi1337/apogee/commit/04292e919ef4b776b0789e0a9e4dfefddbc024ef))
* Gate focus keyword on page-type support ([#319](https://github.com/darshi1337/apogee/issues/319)) ([be281c9](https://github.com/darshi1337/apogee/commit/be281c9ed19aeda65021b2ef5c546cc667d63dd7))
* Guard summarizeActivePage against double-click runs ([#554](https://github.com/darshi1337/apogee/issues/554)) ([a45259a](https://github.com/darshi1337/apogee/commit/a45259a2b2097beb4fdb3cc5d2afa110be56f15e))
* Handle late stream finishes post-cleanup ([b819a4f](https://github.com/darshi1337/apogee/commit/b819a4fd3a86863a243c1feaa1b9d2a977617473))
* Honor focusKeyword in video summarize path ([8c2593e](https://github.com/darshi1337/apogee/commit/8c2593edbc6e1617a18dc25c65bbe9e2dbf1cf7a))
* Honor focusKeyword in video summarize path ([#388](https://github.com/darshi1337/apogee/issues/388)) ([0276c1e](https://github.com/darshi1337/apogee/commit/0276c1eca211c1fc0e7e46a237260f765d923c87))
* Keep aborted multi-tab runs silent ([#468](https://github.com/darshi1337/apogee/issues/468)) ([d6bd87e](https://github.com/darshi1337/apogee/commit/d6bd87ed9c44ebd2b7d879f6df21a4bc12f9cd4f))
* Keep deployed changelog in sync with CHANGELOG.md ([#769](https://github.com/darshi1337/apogee/issues/769)) ([f05c415](https://github.com/darshi1337/apogee/commit/f05c41517b048aa34a455d9188cf67946b8ac227))
* Keep loading verbs during model progress ([#584](https://github.com/darshi1337/apogee/issues/584)) ([60fedb8](https://github.com/darshi1337/apogee/commit/60fedb8f540705f6faf80408012077925f1bb597))
* Keep model download logs in the top card ([#580](https://github.com/darshi1337/apogee/issues/580)) ([f420023](https://github.com/darshi1337/apogee/commit/f420023f4c51ec19962e29332c2a83cc914e4b02))
* Keep remote consent checkboxes in sync after failures ([#838](https://github.com/darshi1337/apogee/issues/838)) ([#850](https://github.com/darshi1337/apogee/issues/850)) ([6da2ebe](https://github.com/darshi1337/apogee/commit/6da2ebe3f2d78bf0967f1bf6b50494a03fe4ee18))
* Keep the model document open while a run starts ([#662](https://github.com/darshi1337/apogee/issues/662)) ([131f519](https://github.com/darshi1337/apogee/commit/131f51973dd8630509cf31830071a1f73c00a52e))
* Keep the worker awake until the summary save ends ([#659](https://github.com/darshi1337/apogee/issues/659)) ([ea6af1b](https://github.com/darshi1337/apogee/commit/ea6af1babc2582f4a672fee0857455064eb5aadc))
* Localize dynamic popup strings ([#641](https://github.com/darshi1337/apogee/issues/641)) ([#665](https://github.com/darshi1337/apogee/issues/665)) ([91eac2f](https://github.com/darshi1337/apogee/commit/91eac2ff1c25f49b278e5a47949f3ce8d4dfa28d))
* Make all-sites host access optional ([#722](https://github.com/darshi1337/apogee/issues/722)) ([#781](https://github.com/darshi1337/apogee/issues/781)) ([6f902b2](https://github.com/darshi1337/apogee/commit/6f902b2ecce9eba0490d112f50722af6da7a59a7))
* Map internal errors to plain messages in model bar, PDF, file and host notes ([#470](https://github.com/darshi1337/apogee/issues/470)) ([#493](https://github.com/darshi1337/apogee/issues/493)) ([b67c1c3](https://github.com/darshi1337/apogee/commit/b67c1c368fe2a6aee4902df88de093a65c6a19ff))
* Model document calls time out instead of hanging the popup ([#469](https://github.com/darshi1337/apogee/issues/469)) ([#651](https://github.com/darshi1337/apogee/issues/651)) ([92d56c6](https://github.com/darshi1337/apogee/commit/92d56c64f3ff854f4814b5063e9bcb6b0c6c40ba))
* Move keyboard focus on extension view changes ([#721](https://github.com/darshi1337/apogee/issues/721)) ([#734](https://github.com/darshi1337/apogee/issues/734)) ([13779e6](https://github.com/darshi1337/apogee/commit/13779e633a847107db9d35d19ff13a15af697cfa))
* No persisted credentials in contributors sync, use loop var ([e82d41b](https://github.com/darshi1337/apogee/commit/e82d41bb9b6bf92a0adb8551c3b34677757877df))
* Pass translationEngine in llama.cpp suggest path ([#411](https://github.com/darshi1337/apogee/issues/411)) ([712b300](https://github.com/darshi1337/apogee/commit/712b3003f4c0464eaa88a2a0265c115ce4ac0c19))
* Past-summary cards no longer put buttons inside a button ([#550](https://github.com/darshi1337/apogee/issues/550)) ([#588](https://github.com/darshi1337/apogee/issues/588)) ([1962a69](https://github.com/darshi1337/apogee/commit/1962a69efc1696327184ef3935f2ded8ecb6f28f))
* Patch brace-expansion and undici transitive vulnerabilities ([ca9e36d](https://github.com/darshi1337/apogee/commit/ca9e36d0c51fe9da8764d88f53bf4783ff3e6905))
* Patch brace-expansion and undici transitive vulnerabilities ([782c568](https://github.com/darshi1337/apogee/commit/782c568fd8c4a6851860b942bd711da9df637c13))
* Preserve shared offscreen runs until the last viewer closes ([#595](https://github.com/darshi1337/apogee/issues/595)) ([b948cc7](https://github.com/darshi1337/apogee/commit/b948cc777fab6ef6c1e4408186ce8c8806243df0))
* **privacy:** Omit session cookies on Bilibili metadata fetch ([#723](https://github.com/darshi1337/apogee/issues/723)) ([#794](https://github.com/darshi1337/apogee/issues/794)) ([f853149](https://github.com/darshi1337/apogee/commit/f853149a2ae5c5cdeaf93da0f7ebb7a54e21547f))
* **privacy:** Sanitize activity audit page titles before storage ([#845](https://github.com/darshi1337/apogee/issues/845)) ([0af0322](https://github.com/darshi1337/apogee/commit/0af0322e73a31dd3e5d43ac5dc335f42b93706e2))
* Rebase-and-retry sync pushes to survive bot races ([40ea861](https://github.com/darshi1337/apogee/commit/40ea861ceedcab39948e2b30f999bf159ae98752))
* Rebuild prompts key when restoring multi-tab summary ([#494](https://github.com/darshi1337/apogee/issues/494)) ([c2977bb](https://github.com/darshi1337/apogee/commit/c2977bba2dff1108bbd6fba2e5afb9f620de1fdb))
* Rebuild prompts key when restoring multi-tab summary ([#494](https://github.com/darshi1337/apogee/issues/494)) ([578d3b8](https://github.com/darshi1337/apogee/commit/578d3b863454efdf3c63abce5bceb0e25a694dd2))
* Reject unsupported file uploads ([#472](https://github.com/darshi1337/apogee/issues/472)) ([#480](https://github.com/darshi1337/apogee/issues/480)) ([8035fa7](https://github.com/darshi1337/apogee/commit/8035fa7668fcce1b148ef2875c070d6df8e90de8))
* **release:** Include contributors in release notes ([#591](https://github.com/darshi1337/apogee/issues/591)) ([086a7ad](https://github.com/darshi1337/apogee/commit/086a7add3754b50afb12fa877d054b973e1542ef))
* **release:** Keep pre-1.0 feature commits on patch versions ([#558](https://github.com/darshi1337/apogee/issues/558)) ([78faf65](https://github.com/darshi1337/apogee/commit/78faf65c96042b4b4664179eec660cc5e9a71a45))
* **release:** Keep release PRs passing checks ([#598](https://github.com/darshi1337/apogee/issues/598)) ([043a520](https://github.com/darshi1337/apogee/commit/043a5207adeba3869bbc4bcdf2af382f81f74a2d))
* Remove unreachable IPv6 loopback host [::1] ([#808](https://github.com/darshi1337/apogee/issues/808)) ([#811](https://github.com/darshi1337/apogee/issues/811)) ([84f5ff5](https://github.com/darshi1337/apogee/commit/84f5ff534b4bdd3fda5c3038250857de0c06d478))
* Report run-expired guidance when opening an expired stream ([#473](https://github.com/darshi1337/apogee/issues/473)) ([#492](https://github.com/darshi1337/apogee/issues/492)) ([a4f34bd](https://github.com/darshi1337/apogee/commit/a4f34bd1b77d92a9f548f5ecdc9c6afa3a674948))
* Scope suggest-questions-bg cache key by focusKeyword ([#392](https://github.com/darshi1337/apogee/issues/392)) ([b88e867](https://github.com/darshi1337/apogee/commit/b88e86744b8d310148c22c159f877074a307dfdc))
* Scope suggest-questions-bg cache key by focusKeyword ([#392](https://github.com/darshi1337/apogee/issues/392)) ([4ddcc9a](https://github.com/darshi1337/apogee/commit/4ddcc9a9d82a8f6be1902fba2e20a9752c75e394))
* **security:** Redact URL fragments in log messages ([#828](https://github.com/darshi1337/apogee/issues/828)) ([9803072](https://github.com/darshi1337/apogee/commit/980307251f35c0f87e3268a73dec5c1f3b798231))
* Self-host contributor badge svgs in readme ([4c284bd](https://github.com/darshi1337/apogee/commit/4c284bd89cbfc17ccf9d0f54c69ca7caa7579f14))
* Self-host readme badges so every badge renders ([0542b04](https://github.com/darshi1337/apogee/commit/0542b04dacf91fa53f283757105e6bf419dc9b32))
* Settings language, custom instructions and private hosts fields have accessible names ([#549](https://github.com/darshi1337/apogee/issues/549)) ([#572](https://github.com/darshi1337/apogee/issues/572)) ([15b8a80](https://github.com/darshi1337/apogee/commit/15b8a80e7b87735c1b81ab474385b5a6aba4e56a))
* Share storage locks across popup and worker ([#634](https://github.com/darshi1337/apogee/issues/634)) ([#715](https://github.com/darshi1337/apogee/issues/715)) ([c6d9cfe](https://github.com/darshi1337/apogee/commit/c6d9cfee7d32f02d796d6629b28129251247052c))
* Show empty-result fault on blank summary output ([#467](https://github.com/darshi1337/apogee/issues/467)) ([#479](https://github.com/darshi1337/apogee/issues/479)) ([e53e164](https://github.com/darshi1337/apogee/commit/e53e16409d8f5d5ab0b9c84c7eebd06247ac9f3d))
* Show focus keyword for video and discussion, gate cache on multi-tab only ([03fdf7d](https://github.com/darshi1337/apogee/commit/03fdf7d53e2c9c76d0c80dbb7808d56b39c4e6fe))
* Show focus keyword for video and discussion, gate cache on multi-tab only ([#390](https://github.com/darshi1337/apogee/issues/390)) ([4c42680](https://github.com/darshi1337/apogee/commit/4c42680910e121683ee2f7027427fdb3bf70969d))
* Sign release artifacts from repo root, wire scorecard token ([5484e74](https://github.com/darshi1337/apogee/commit/5484e744ed16d07bd624f5ed25dd690a831049c2))
* Sign release artifacts from repo root, wire scorecard token ([030f115](https://github.com/darshi1337/apogee/commit/030f115b23f423b4b708c9e36cf6146c2867d12e))
* Sign release artifacts with cosign ([db459e6](https://github.com/darshi1337/apogee/commit/db459e607b2f48a939ef48aebd96f627839d1ab6))
* Sign release artifacts with cosign, js cli has no sign command ([e2b7b91](https://github.com/darshi1337/apogee/commit/e2b7b915932f6ad156070409ed770e868119012a))
* Sign with @sigstore/cli, sigstore pkg has no executable ([dfb9002](https://github.com/darshi1337/apogee/commit/dfb9002f3a84a97a1f0442363b5944d9f055e857))
* Sign with @sigstore/cli, sigstore pkg has no executable ([be62691](https://github.com/darshi1337/apogee/commit/be62691f5deefd279baf9bcf47a682d68d331a00))
* Skip multi-tab ready notification when view state is not saved ([#496](https://github.com/darshi1337/apogee/issues/496)) ([f63ce80](https://github.com/darshi1337/apogee/commit/f63ce809bc51ce8629296e869ebb17869eaa3c44))
* Skip multi-tab ready notification when view state is not saved ([#496](https://github.com/darshi1337/apogee/issues/496)) ([1bb1398](https://github.com/darshi1337/apogee/commit/1bb1398e9c60be15af181e53c7bf07ff3720ec08))
* **storage:** Strip ports from private host entries ([#824](https://github.com/darshi1337/apogee/issues/824)) ([cb1457c](https://github.com/darshi1337/apogee/commit/cb1457cbfc832cc3a8c42ac6962b23dba9503ae7))
* **storage:** Wipe activity audit log with cached data ([#829](https://github.com/darshi1337/apogee/issues/829)) ([4f667b3](https://github.com/darshi1337/apogee/commit/4f667b3b0e9c43b93ac9e6671ec7b6553b099ea2))
* **stream-cleanup:** Schedule cleanup when local streams are created ([#544](https://github.com/darshi1337/apogee/issues/544)) ([#564](https://github.com/darshi1337/apogee/issues/564)) ([9f53a0e](https://github.com/darshi1337/apogee/commit/9f53a0e1d36986a9ccceaba85eb18394b9a8728f))
* Strip echoed content fences from stored summaries and previews ([#885](https://github.com/darshi1337/apogee/issues/885)) ([b7db797](https://github.com/darshi1337/apogee/commit/b7db79790d7e61361eea6c92fd0a3d0cf5c55eac))
* **suggest-questions:** Align prompts cache keys across UI and background ([#497](https://github.com/darshi1337/apogee/issues/497)) ([#555](https://github.com/darshi1337/apogee/issues/555)) ([41a0d94](https://github.com/darshi1337/apogee/commit/41a0d94d1f14b69319845f2c17c82e7479a0399a))
* **suggest-questions:** Scope prompts cache by response format ([#498](https://github.com/darshi1337/apogee/issues/498)) ([#566](https://github.com/darshi1337/apogee/issues/566)) ([9cfaa6f](https://github.com/darshi1337/apogee/commit/9cfaa6fb2d3f1dc19158fb3e1c63af4ea7c0cf4c))
* **suggest-questions:** Use focus and instructions in fresh prompts ([#498](https://github.com/darshi1337/apogee/issues/498)) ([#523](https://github.com/darshi1337/apogee/issues/523)) ([dd677bc](https://github.com/darshi1337/apogee/commit/dd677bc9a94df8e60daa8401b7243bbc911ddcee))
* Surface offscreen-ready timeout error via shared withTimeout ([b8a3cb4](https://github.com/darshi1337/apogee/commit/b8a3cb47361ba11be9ed67b47ca3d448272ed9fc))
* Surface offscreen-ready timeout error via shared withTimeout ([f8d8a3e](https://github.com/darshi1337/apogee/commit/f8d8a3ecc1858de0ac8704f04f22c76e2ab440db))
* Sync contributors wall on every main push, weekly schedule ([cbfe0f5](https://github.com/darshi1337/apogee/commit/cbfe0f5aadffc2b4f4be85f882bd5317f8c025da))
* Sync input maxlengths from JS caps ([b9f4413](https://github.com/darshi1337/apogee/commit/b9f44135cdcb4b59e17042603bff19a8bea19e3e))
* Sync input maxlengths from JS caps ([#320](https://github.com/darshi1337/apogee/issues/320)) ([642169a](https://github.com/darshi1337/apogee/commit/642169a8510b2582aa9a57113b77a96c248e0230))
* Tighten late stream-finish retention ([ae31c7c](https://github.com/darshi1337/apogee/commit/ae31c7cdc6779622d54df3350a35df61259e76e2))
* UI polish — solid hover background and shorter disclosure text ([#891](https://github.com/darshi1337/apogee/issues/891)) ([ac92e63](https://github.com/darshi1337/apogee/commit/ac92e631732306f0ee9691e00c3588d4248eb13d))
* **ui:** Pass focusKeyword to cache key functions on restore path ([#391](https://github.com/darshi1337/apogee/issues/391)) ([775d581](https://github.com/darshi1337/apogee/commit/775d581e0a92576a359cc58dbb88c9f7f3a938be))
* **ui:** Pass focusKeyword to cache key functions on restore path ([#391](https://github.com/darshi1337/apogee/issues/391)) ([5444aa6](https://github.com/darshi1337/apogee/commit/5444aa6ea8b542b39329143383bffdd84b37eb81))
* Use cosign --bundle, old output flags removed in v3 ([6d68e74](https://github.com/darshi1337/apogee/commit/6d68e742f289a690561c5cb6c1e9472aaa52bcc7))
* Use cosign --bundle, old output flags removed in v3 ([bf97398](https://github.com/darshi1337/apogee/commit/bf97398947e2a8d826802f0b40f5ec749d886898))
* Use existing github_actions label for Dependabot workflow PRs ([#620](https://github.com/darshi1337/apogee/issues/620)) ([bf241cd](https://github.com/darshi1337/apogee/commit/bf241cda272e8cd2c7aae2ce96fd7a13d6d125f4))
* Use static shields for contributor badges in readme ([bfcc1f4](https://github.com/darshi1337/apogee/commit/bfcc1f45cb84a0e455110d38a8843e417ac7576b))
* Wrap chip buttons into grid at narrow side-panel widths ([#887](https://github.com/darshi1337/apogee/issues/887)) ([410ce45](https://github.com/darshi1337/apogee/commit/410ce453eb9f3e80dd46925bfc32168a94213de8))


### Changed

* Build history embeddings on demand ([#571](https://github.com/darshi1337/apogee/issues/571)) ([cf82d64](https://github.com/darshi1337/apogee/commit/cf82d649f89868b5c2b5e7ab5e67b49dba3bb24f))
* Slow live summary redraws as output grows ([#693](https://github.com/darshi1337/apogee/issues/693)) ([4841e5f](https://github.com/darshi1337/apogee/commit/4841e5f48fcbcf9d588fc11dbcfc49cbed5c56e5))


### Security

* Override css-what to 8.1.0 (GHSA-4x64-245j-54h4) ([#801](https://github.com/darshi1337/apogee/issues/801)) ([446d571](https://github.com/darshi1337/apogee/commit/446d5710ddcae2d2a50517b3bec3830df4dd00d1))
* Scope loopback Origin-strip rule to extension requests ([#726](https://github.com/darshi1337/apogee/issues/726)) ([#742](https://github.com/darshi1337/apogee/issues/742)) ([63e4e0c](https://github.com/darshi1337/apogee/commit/63e4e0cc73324225a1a47f86b16f406497b223f8))

## [Unreleased]

### Added

- Add shared remote client and opt-in setup (stage A) (#606) ([bde073d](https://github.com/darshi1337/apogee/commit/bde073da029f68ff97ea81eb2fef64133b6169f4))
- Add RTL summary languages (#622) ([8afc5e4](https://github.com/darshi1337/apogee/commit/8afc5e4f5f1fc1a40bd4413d73e1cbe25381c42b))
- Support multiple llama-server models in router mode (#618) ([101c06c](https://github.com/darshi1337/apogee/commit/101c06c0906f39b80ee662a9a5bc26cc0b14eb88))
- Enable opt-in remote Summary and Ask (B1) (#617) ([bb219ba](https://github.com/darshi1337/apogee/commit/bb219baa7c049d6c36bf36c3545bd59d85b27414))
- Enable remote background summaries, multi-tab synthesis and follow-up questions (B2) (#664) ([c072a80](https://github.com/darshi1337/apogee/commit/c072a800c885d330919f182e6526185daf8aaad4))
- Implement idle unload for main model (#699) ([8e0990e](https://github.com/darshi1337/apogee/commit/8e0990e50d9944896f30d773c480c7ad540a4c12))
- Implement timestamp linking and seeking for video content (#817) ([0a9f1b2](https://github.com/darshi1337/apogee/commit/0a9f1b2204f893503c29f2074234754379c9abec))
- Add post-save review prompt (#820) ([e9a5d0d](https://github.com/darshi1337/apogee/commit/e9a5d0d43cffaf8a7114cda7c37b5c9d511c9e54))
- Cache downloaded direct media with TTL and size cap (#868) ([874a4e7](https://github.com/darshi1337/apogee/commit/874a4e75a96ed3a197cdec9bcce0122c30a13bf2))
- Summaries expire after 30 days and identical content reuses saved summaries (#862) (#872) ([bcb752e](https://github.com/darshi1337/apogee/commit/bcb752e396f300e4e0ebcde8c7f2a30412f7723f))
- Add podcast and RSS/Atom feed extraction with transcript preference (#439) ([01b30d4](https://github.com/darshi1337/apogee/commit/01b30d4049063bf631f496e1365f7eee307bf49e))
- Add local audio/video transcription with speaker diarization and fail-closed limits (#440) ([de87a61](https://github.com/darshi1337/apogee/commit/de87a61be7c083314fdb06b413623ef37fd3184b))
- Add video slides, embedded media detection, and social video handling (#441) ([adec23a](https://github.com/darshi1337/apogee/commit/adec23a6665dbf74ffebd1bab63e6d6cbf40a8ee))

### Fixed

- Past-summary cards no longer put buttons inside a button (#550) (#588) ([1962a69](https://github.com/darshi1337/apogee/commit/1962a69efc1696327184ef3935f2ded8ecb6f28f))
- Include contributors in release notes (#591) ([086a7ad](https://github.com/darshi1337/apogee/commit/086a7add3754b50afb12fa877d054b973e1542ef))
- Preserve shared offscreen runs until the last viewer closes (#595) ([b948cc7](https://github.com/darshi1337/apogee/commit/b948cc777fab6ef6c1e4408186ce8c8806243df0))
- Keep release PRs passing checks (#598) ([043a520](https://github.com/darshi1337/apogee/commit/043a5207adeba3869bbc4bcdf2af382f81f74a2d))
- Override minimatch to 11.0.4 for GHSA-g3hv-75wg-m249 (#603) ([3924ebf](https://github.com/darshi1337/apogee/commit/3924ebf9eb33471946f4f91584e5bed42c478d69))
- Use existing github_actions label for Dependabot workflow PRs (#620) ([bf241cd](https://github.com/darshi1337/apogee/commit/bf241cda272e8cd2c7aae2ce96fd7a13d6d125f4))
- Tighten late stream-finish retention ([ae31c7c](https://github.com/darshi1337/apogee/commit/ae31c7cdc6779622d54df3350a35df61259e76e2))
- Bump reviewdog/action-actionlint (#635) ([196c028](https://github.com/darshi1337/apogee/commit/196c02841d16b87b59ccf6b2957ca5b2fcb45699))
- Bump the npm-minor-patch group in /apogee-extension with 4 updates (#646) ([a25db52](https://github.com/darshi1337/apogee/commit/a25db521c8567b50a152a374efad2d72fe8cff76))
- Bump zizmorcore/zizmor-action (#647) ([2b9d65f](https://github.com/darshi1337/apogee/commit/2b9d65f7d3636afd9cbf2ed251a164e76db95a3d))
- Bump the github-actions group with 2 updates (#648) ([a227211](https://github.com/darshi1337/apogee/commit/a22721156dd4fd30e194ec650fbaf66c9098d4c4))
- Finish each stream once (#628) (#649) ([eb35057](https://github.com/darshi1337/apogee/commit/eb35057c862658ccbc532a74446043bbdc7fdd9b))
- Model document calls time out instead of hanging the popup (#469) (#651) ([92d56c6](https://github.com/darshi1337/apogee/commit/92d56c64f3ff854f4814b5063e9bcb6b0c6c40ba))
- Add focus-visible rings to the home action and chip buttons (#653) ([be7f4df](https://github.com/darshi1337/apogee/commit/be7f4df5506d614507ef3fdfacd32446e9a4f5d9))
- Bump the github-actions group with 3 updates (#657) ([c10b7cb](https://github.com/darshi1337/apogee/commit/c10b7cb8fe64769f3a845064ef747a53702c5aa7))
- Bump node-forge from 1.4.2 to 1.4.3 in /apogee-extension (#658) ([4912091](https://github.com/darshi1337/apogee/commit/49120915864f8dc6400ddd1a5496637fe6b453e2))
- Keep the worker awake until the summary save ends (#659) ([ea6af1b](https://github.com/darshi1337/apogee/commit/ea6af1babc2582f4a672fee0857455064eb5aadc))
- Keep the model document open while a run starts (#662) ([131f519](https://github.com/darshi1337/apogee/commit/131f51973dd8630509cf31830071a1f73c00a52e))
- Localize dynamic popup strings (#641) (#665) ([91eac2f](https://github.com/darshi1337/apogee/commit/91eac2ff1c25f49b278e5a47949f3ce8d4dfa28d))
- Bump vite in /apogee-extension in the npm-minor-patch group (#675) ([313e4bd](https://github.com/darshi1337/apogee/commit/313e4bd4b40103e3ff9a95cfc7c2528d08555923))
- Bump reviewdog/action-actionlint (#676) ([f9b8e87](https://github.com/darshi1337/apogee/commit/f9b8e87d40db6ebd4e18b19a41511d47621259f6))
- Avoid rescheduling stream cleanup on every chunk (#640) (#677) ([5f9e3ca](https://github.com/darshi1337/apogee/commit/5f9e3cabaf60a0b8f0df9ea61a35bece13791ac6))
- Bump reviewdog/action-actionlint (#683) ([431bdcc](https://github.com/darshi1337/apogee/commit/431bdcc8094ee024e71f7421204b5792dfd1dffd))
- Bump the npm-minor-patch group in /apogee-extension with 2 updates (#684) ([66159e1](https://github.com/darshi1337/apogee/commit/66159e1cdc0456b2c7ad5f17ff149b27d10ba14b))
- Use array form for postCreateCommand (#694) ([de47a0c](https://github.com/darshi1337/apogee/commit/de47a0c4f7508e698b25cad9cf90091ad145102f))
- Bump reviewdog/action-actionlint (#697) ([7fcc205](https://github.com/darshi1337/apogee/commit/7fcc205db1c4d60939dfc093c873e65821a1a034))
- Check the starred list for the PR author in the star gate (#702) ([2c4a96c](https://github.com/darshi1337/apogee/commit/2c4a96ca3f4f8fa57aacab6ea214ffdc0c15a163))
- Bump prettier in /apogee-extension in the npm-minor-patch group (#705) ([ea29ed5](https://github.com/darshi1337/apogee/commit/ea29ed5d71c845e5b6e8dffe250e73f3a007b231))
- Bump prettier in /apogee-extension in the npm-minor-patch group (#709) ([ad8c66e](https://github.com/darshi1337/apogee/commit/ad8c66e2094d31ea8943031600bee27fbb3fe420))
- Bump reviewdog/action-actionlint (#710) ([120264b](https://github.com/darshi1337/apogee/commit/120264bcb5e71de0411597a95f61fdf0156fd47e))
- Share storage locks across popup and worker (#634) (#715) ([c6d9cfe](https://github.com/darshi1337/apogee/commit/c6d9cfee7d32f02d796d6629b28129251247052c))
- Bump the npm-minor-patch group in /apogee-extension with 2 updates (#719) ([fd83af0](https://github.com/darshi1337/apogee/commit/fd83af07e38e0e462d61ffb3bd3643eb22cd8bd9))
- Bump actions/dependency-review-action (#730) ([400fec8](https://github.com/darshi1337/apogee/commit/400fec89e33e51bb79713cd20fa71640b04992ce))
- Cache past summary search inputs and scope embeddings (#731) ([a5bd03c](https://github.com/darshi1337/apogee/commit/a5bd03c28af19169548fb27347dfec91d7949cab))
- Move keyboard focus on extension view changes (#721) (#734) ([13779e6](https://github.com/darshi1337/apogee/commit/13779e633a847107db9d35d19ff13a15af697cfa))
- Bump ossf/scorecard-action (#738) ([67c283b](https://github.com/darshi1337/apogee/commit/67c283b7738a35436db57126de04e0ed8c7cbe33))
- Bump addons-linter (#741) ([5b43435](https://github.com/darshi1337/apogee/commit/5b4343570e5d301488447cfc50f173600a57e6d7))
- Bump the github-actions group with 3 updates (#756) ([c6ec0bd](https://github.com/darshi1337/apogee/commit/c6ec0bd0024d7172b15341fae2ca7a1777c3390c))
- Bump eslint-config-prettier (#759) ([4f84bbd](https://github.com/darshi1337/apogee/commit/4f84bbd1fca26d2460f07b7707634e92b030dc0b))
- Bump cross-spawn to 7.1.2 (Dependabot #45) (#760) ([112954d](https://github.com/darshi1337/apogee/commit/112954d0043fcff8479b4d437f0ef0989fd910bf))
- Bump minimatch to 11.0.10 (Dependabot #47) (#762) ([f37914e](https://github.com/darshi1337/apogee/commit/f37914e66ae2dcdc58c8b339705292c91ca59c9e))
- Bump the github-actions group with 3 updates (#766) ([036a8e6](https://github.com/darshi1337/apogee/commit/036a8e671ff03d53a33d09e3138b19c9780b26f3))
- Keep deployed changelog in sync with CHANGELOG.md (#769) ([f05c415](https://github.com/darshi1337/apogee/commit/f05c41517b048aa34a455d9188cf67946b8ac227))
- Bump node-forge to 1.4.4 (Dependabot #48) (#771) ([b7a3d91](https://github.com/darshi1337/apogee/commit/b7a3d917e8bcf17667e7fc8d7293dc7adbf36729))
- Bump vite in /apogee-extension in the npm-minor-patch group (#775) ([aa7e052](https://github.com/darshi1337/apogee/commit/aa7e052aed958b2b59c377566defc42dc38a0693))
- Bump the npm-minor-patch group in /apogee-extension with 3 updates (#780) ([e065125](https://github.com/darshi1337/apogee/commit/e06512547d2b41778bf8aa742bb988832494635f))
- Bump addons-linter (#782) ([f537c4d](https://github.com/darshi1337/apogee/commit/f537c4d1526ef0c0f0edc90d5c375b756721240d))
- Make all-sites host access optional (#722) (#781) ([6f902b2](https://github.com/darshi1337/apogee/commit/6f902b2ecce9eba0490d112f50722af6da7a59a7))
- Bump globals in /apogee-extension in the npm-minor-patch group (#789) ([1c5efab](https://github.com/darshi1337/apogee/commit/1c5efabddc1df86fbcfbd991f2c1c261b9c8da3b))
- Bump actions/setup-node (#790) ([56374cb](https://github.com/darshi1337/apogee/commit/56374cbe676218ed8cbc942f670aff2e105eacc9))
- Omit session cookies on Bilibili metadata fetch (#723) (#794) ([f853149](https://github.com/darshi1337/apogee/commit/f853149a2ae5c5cdeaf93da0f7ebb7a54e21547f))
- Bump web-ext in /apogee-extension in the npm-minor-patch group (#798) ([00c2432](https://github.com/darshi1337/apogee/commit/00c2432e57addf97f140ced8fa190d1c2244bd6a))
- Bump reviewdog/action-actionlint (#799) ([d026aa5](https://github.com/darshi1337/apogee/commit/d026aa55dad1764d56052d23071b67858f2726b3))
- Bump vite in /apogee-extension in the npm-minor-patch group (#800) ([fae5e9a](https://github.com/darshi1337/apogee/commit/fae5e9a7861d0ea3953bb9ac19fdea445dfad87a))
- Announce clear cached data success (#809) (#810) ([005d148](https://github.com/darshi1337/apogee/commit/005d14896fd7446caf8fa527e7303649a6eb061e))
- Remove unreachable IPv6 loopback host [::1] (#808) (#811) ([84f5ff5](https://github.com/darshi1337/apogee/commit/84f5ff534b4bdd3fda5c3038250857de0c06d478))
- Broadcast terminal error on early remote suggestion failures (#807) (#812) ([1bde0fb](https://github.com/darshi1337/apogee/commit/1bde0fbfa1783fe94cb5b45ef49f60fce7921cfd))
- Bump eslint-config-prettier (#821) ([4603abe](https://github.com/darshi1337/apogee/commit/4603abe6531dbc3686ff7e15bc67037d7b728cdb))
- Bump googleapis/release-please-action (#822) ([1888869](https://github.com/darshi1337/apogee/commit/18888690d992e5d0ee542fcd742e8b5c7cd6eeda))
- Strip ports from private host entries (#824) ([cb1457c](https://github.com/darshi1337/apogee/commit/cb1457cbfc832cc3a8c42ac6962b23dba9503ae7))
- Wipe activity audit log with cached data (#829) ([4f667b3](https://github.com/darshi1337/apogee/commit/4f667b3b0e9c43b93ac9e6671ec7b6553b099ea2))
- Redact URL fragments in log messages (#828) ([9803072](https://github.com/darshi1337/apogee/commit/980307251f35c0f87e3268a73dec5c1f3b798231))
- Bump prettier in /apogee-extension in the npm-minor-patch group (#835) ([ddc4985](https://github.com/darshi1337/apogee/commit/ddc4985f432553f5de84b1fead151795658a18ea))
- Bump the github-actions group with 3 updates (#836) ([c53be27](https://github.com/darshi1337/apogee/commit/c53be27f08563501dde2d85a362a0f8fa96e19cc))
- Bump the npm-minor-patch group in /apogee-extension with 2 updates (#846) ([dd4d667](https://github.com/darshi1337/apogee/commit/dd4d6672903f500ce976e6d2dd7a1252cab46189))
- Respect custom PDF text limits (#841) ([ed0b751](https://github.com/darshi1337/apogee/commit/ed0b751af7d1a6c1902a08871842df12d1b04818))
- Sanitize activity audit page titles before storage (#845) ([0af0322](https://github.com/darshi1337/apogee/commit/0af0322e73a31dd3e5d43ac5dc335f42b93706e2))
- Keep remote consent checkboxes in sync after failures (#838) (#850) ([6da2ebe](https://github.com/darshi1337/apogee/commit/6da2ebe3f2d78bf0967f1bf6b50494a03fe4ee18))
- Bump the npm-minor-patch group in /apogee-extension with 3 updates (#866) ([8a31036](https://github.com/darshi1337/apogee/commit/8a31036727cbfdcf42d0c59059f7241cefd65480))
- Bump reviewdog/action-actionlint (#867) ([dd0a6a0](https://github.com/darshi1337/apogee/commit/dd0a6a0e7c3e41ddd0305a6677ee9557244ecbfb))
- Bump the github-actions group with 3 updates (#871) ([7933bd7](https://github.com/darshi1337/apogee/commit/7933bd7b46dcb482990034725cc35056db717f00))
- Bump actions/upload-pages-artifact (#874) ([5cfed29](https://github.com/darshi1337/apogee/commit/5cfed298927379abe4ce75dab3985ba25584fc7c))
- Strip echoed content fences from stored summaries and previews (#885) ([b7db797](https://github.com/darshi1337/apogee/commit/b7db79790d7e61361eea6c92fd0a3d0cf5c55eac))
- Wrap chip buttons into grid at narrow side-panel widths (#887) ([410ce45](https://github.com/darshi1337/apogee/commit/410ce453eb9f3e80dd46925bfc32168a94213de8))
- Force 2x2 chip grid in side panel (#889) ([83370f3](https://github.com/darshi1337/apogee/commit/83370f3386bccc614af5130663b6c4fae688a54d))
- UI polish — solid hover background and shorter disclosure text (#891) ([ac92e63](https://github.com/darshi1337/apogee/commit/ac92e631732306f0ee9691e00c3588d4248eb13d))

### Changed

- Slow live summary redraws as output grows (#693) ([4841e5f](https://github.com/darshi1337/apogee/commit/4841e5f48fcbcf9d588fc11dbcfc49cbed5c56e5))

### Security

- Scope loopback Origin-strip rule to extension requests (#726) (#742) ([63e4e0c](https://github.com/darshi1337/apogee/commit/63e4e0cc73324225a1a47f86b16f406497b223f8))
- Override css-what to 8.1.0 (GHSA-4x64-245j-54h4) (#801) ([446d571](https://github.com/darshi1337/apogee/commit/446d5710ddcae2d2a50517b3bec3830df4dd00d1))

## [0.3.0](https://github.com/darshi1337/apogee/compare/v0.2.5...v0.3.0) (2026-12-24)

### Added

- Add shared remote client and opt-in setup (stage A) (#606) ([bde073d](https://github.com/darshi1337/apogee/commit/bde073da029f68ff97ea81eb2fef64133b6169f4))
- Add RTL summary languages (#622) ([8afc5e4](https://github.com/darshi1337/apogee/commit/8afc5e4f5f1fc1a40bd4413d73e1cbe25381c42b))
- Support multiple llama-server models in router mode (#618) ([101c06c](https://github.com/darshi1337/apogee/commit/101c06c0906f39b80ee662a9a5bc26cc0b14eb88))
- Enable opt-in remote Summary and Ask (B1) (#617) ([bb219ba](https://github.com/darshi1337/apogee/commit/bb219baa7c049d6c36bf36c3545bd59d85b27414))
- Enable remote background summaries, multi-tab synthesis and follow-up questions (B2) (#664) ([c072a80](https://github.com/darshi1337/apogee/commit/c072a800c885d330919f182e6526185daf8aaad4))
- Implement idle unload for main model (#699) ([8e0990e](https://github.com/darshi1337/apogee/commit/8e0990e50d9944896f30d773c480c7ad540a4c12))
- Implement timestamp linking and seeking for video content (#817) ([0a9f1b2](https://github.com/darshi1337/apogee/commit/0a9f1b2204f893503c29f2074234754379c9abec))
- Add post-save review prompt (#820) ([e9a5d0d](https://github.com/darshi1337/apogee/commit/e9a5d0d43cffaf8a7114cda7c37b5c9d511c9e54))
- Cache downloaded direct media with TTL and size cap (#868) ([874a4e7](https://github.com/darshi1337/apogee/commit/874a4e75a96ed3a197cdec9bcce0122c30a13bf2))
- Summaries expire after 30 days and identical content reuses saved summaries (#862) (#872) ([bcb752e](https://github.com/darshi1337/apogee/commit/bcb752e396f300e4e0ebcde8c7f2a30412f7723f))
- Add podcast and RSS/Atom feed extraction with transcript preference (#439) ([01b30d4](https://github.com/darshi1337/apogee/commit/01b30d4049063bf631f496e1365f7eee307bf49e))
- Add local audio/video transcription with speaker diarization and fail-closed limits (#440) ([de87a61](https://github.com/darshi1337/apogee/commit/de87a61be7c083314fdb06b413623ef37fd3184b))
- Add video slides, embedded media detection, and social video handling (#441) ([adec23a](https://github.com/darshi1337/apogee/commit/adec23a6665dbf74ffebd1bab63e6d6cbf40a8ee))

### Fixed

- Past-summary cards no longer put buttons inside a button (#550) (#588) ([1962a69](https://github.com/darshi1337/apogee/commit/1962a69efc1696327184ef3935f2ded8ecb6f28f))
- Include contributors in release notes (#591) ([086a7ad](https://github.com/darshi1337/apogee/commit/086a7add3754b50afb12fa877d054b973e1542ef))
- Preserve shared offscreen runs until the last viewer closes (#595) ([b948cc7](https://github.com/darshi1337/apogee/commit/b948cc777fab6ef6c1e4408186ce8c8806243df0))
- Keep release PRs passing checks (#598) ([043a520](https://github.com/darshi1337/apogee/commit/043a5207adeba3869bbc4bcdf2af382f81f74a2d))
- Override minimatch to 11.0.4 for GHSA-g3hv-75wg-m249 (#603) ([3924ebf](https://github.com/darshi1337/apogee/commit/3924ebf9eb33471946f4f91584e5bed42c478d69))
- Use existing github_actions label for Dependabot workflow PRs (#620) ([bf241cd](https://github.com/darshi1337/apogee/commit/bf241cda272e8cd2c7aae2ce96fd7a13d6d125f4))
- Tighten late stream-finish retention ([ae31c7c](https://github.com/darshi1337/apogee/commit/ae31c7cdc6779622d54df3350a35df61259e76e2))
- Bump reviewdog/action-actionlint (#635) ([196c028](https://github.com/darshi1337/apogee/commit/196c02841d16b87b59ccf6b2957ca5b2fcb45699))
- Bump the npm-minor-patch group in /apogee-extension with 4 updates (#646) ([a25db52](https://github.com/darshi1337/apogee/commit/a25db521c8567b50a152a374efad2d72fe8cff76))
- Bump zizmorcore/zizmor-action (#647) ([2b9d65f](https://github.com/darshi1337/apogee/commit/2b9d65f7d3636afd9cbf2ed251a164e76db95a3d))
- Bump the github-actions group with 2 updates (#648) ([a227211](https://github.com/darshi1337/apogee/commit/a22721156dd4fd30e194ec650fbaf66c9098d4c4))
- Finish each stream once (#628) (#649) ([eb35057](https://github.com/darshi1337/apogee/commit/eb35057c862658ccbc532a74446043bbdc7fdd9b))
- Model document calls time out instead of hanging the popup (#469) (#651) ([92d56c6](https://github.com/darshi1337/apogee/commit/92d56c64f3ff854f4814b5063e9bcb6b0c6c40ba))
- Add focus-visible rings to the home action and chip buttons (#653) ([be7f4df](https://github.com/darshi1337/apogee/commit/be7f4df5506d614507ef3fdfacd32446e9a4f5d9))
- Bump the github-actions group with 3 updates (#657) ([c10b7cb](https://github.com/darshi1337/apogee/commit/c10b7cb8fe64769f3a845064ef747a53702c5aa7))
- Bump node-forge from 1.4.2 to 1.4.3 in /apogee-extension (#658) ([4912091](https://github.com/darshi1337/apogee/commit/49120915864f8dc6400ddd1a5496637fe6b453e2))
- Keep the worker awake until the summary save ends (#659) ([ea6af1b](https://github.com/darshi1337/apogee/commit/ea6af1babc2582f4a672fee0857455064eb5aadc))
- Keep the model document open while a run starts (#662) ([131f519](https://github.com/darshi1337/apogee/commit/131f51973dd8630509cf31830071a1f73c00a52e))
- Localize dynamic popup strings (#641) (#665) ([91eac2f](https://github.com/darshi1337/apogee/commit/91eac2ff1c25f49b278e5a47949f3ce8d4dfa28d))
- Bump vite in /apogee-extension in the npm-minor-patch group (#675) ([313e4bd](https://github.com/darshi1337/apogee/commit/313e4bd4b40103e3ff9a95cfc7c2528d08555923))
- Bump reviewdog/action-actionlint (#676) ([f9b8e87](https://github.com/darshi1337/apogee/commit/f9b8e87d40db6ebd4e18b19a41511d47621259f6))
- Avoid rescheduling stream cleanup on every chunk (#640) (#677) ([5f9e3ca](https://github.com/darshi1337/apogee/commit/5f9e3cabaf60a0b8f0df9ea61a35bece13791ac6))
- Bump reviewdog/action-actionlint (#683) ([431bdcc](https://github.com/darshi1337/apogee/commit/431bdcc8094ee024e71f7421204b5792dfd1dffd))
- Bump the npm-minor-patch group in /apogee-extension with 2 updates (#684) ([66159e1](https://github.com/darshi1337/apogee/commit/66159e1cdc0456b2c7ad5f17ff149b27d10ba14b))
- Use array form for postCreateCommand (#694) ([de47a0c](https://github.com/darshi1337/apogee/commit/de47a0c4f7508e698b25cad9cf90091ad145102f))
- Bump reviewdog/action-actionlint (#697) ([7fcc205](https://github.com/darshi1337/apogee/commit/7fcc205db1c4d60939dfc093c873e65821a1a034))
- Check the starred list for the PR author in the star gate (#702) ([2c4a96c](https://github.com/darshi1337/apogee/commit/2c4a96ca3f4f8fa57aacab6ea214ffdc0c15a163))
- Bump prettier in /apogee-extension in the npm-minor-patch group (#705) ([ea29ed5](https://github.com/darshi1337/apogee/commit/ea29ed5d71c845e5b6e8dffe250e73f3a007b231))
- Bump prettier in /apogee-extension in the npm-minor-patch group (#709) ([ad8c66e](https://github.com/darshi1337/apogee/commit/ad8c66e2094d31ea8943031600bee27fbb3fe420))
- Bump reviewdog/action-actionlint (#710) ([120264b](https://github.com/darshi1337/apogee/commit/120264bcb5e71de0411597a95f61fdf0156fd47e))
- Share storage locks across popup and worker (#634) (#715) ([c6d9cfe](https://github.com/darshi1337/apogee/commit/c6d9cfee7d32f02d796d6629b28129251247052c))
- Bump the npm-minor-patch group in /apogee-extension with 2 updates (#719) ([fd83af0](https://github.com/darshi1337/apogee/commit/fd83af07e38e0e462d61ffb3bd3643eb22cd8bd9))
- Bump actions/dependency-review-action (#730) ([400fec8](https://github.com/darshi1337/apogee/commit/400fec89e33e51bb79713cd20fa71640b04992ce))
- Cache past summary search inputs and scope embeddings (#731) ([a5bd03c](https://github.com/darshi1337/apogee/commit/a5bd03c28af19169548fb27347dfec91d7949cab))
- Move keyboard focus on extension view changes (#721) (#734) ([13779e6](https://github.com/darshi1337/apogee/commit/13779e633a847107db9d35d19ff13a15af697cfa))
- Bump ossf/scorecard-action (#738) ([67c283b](https://github.com/darshi1337/apogee/commit/67c283b7738a35436db57126de04e0ed8c7cbe33))
- Bump addons-linter (#741) ([5b43435](https://github.com/darshi1337/apogee/commit/5b4343570e5d301488447cfc50f173600a57e6d7))
- Bump the github-actions group with 3 updates (#756) ([c6ec0bd](https://github.com/darshi1337/apogee/commit/c6ec0bd0024d7172b15341fae2ca7a1777c3390c))
- Bump eslint-config-prettier (#759) ([4f84bbd](https://github.com/darshi1337/apogee/commit/4f84bbd1fca26d2460f07b7707634e92b030dc0b))
- Bump cross-spawn to 7.1.2 (Dependabot #45) (#760) ([112954d](https://github.com/darshi1337/apogee/commit/112954d0043fcff8479b4d437f0ef0989fd910bf))
- Bump minimatch to 11.0.10 (Dependabot #47) (#762) ([f37914e](https://github.com/darshi1337/apogee/commit/f37914e66ae2dcdc58c8b339705292c91ca59c9e))
- Bump the github-actions group with 3 updates (#766) ([036a8e6](https://github.com/darshi1337/apogee/commit/036a8e671ff03d53a33d09e3138b19c9780b26f3))
- Keep deployed changelog in sync with CHANGELOG.md (#769) ([f05c415](https://github.com/darshi1337/apogee/commit/f05c41517b048aa34a455d9188cf67946b8ac227))
- Bump node-forge to 1.4.4 (Dependabot #48) (#771) ([b7a3d91](https://github.com/darshi1337/apogee/commit/b7a3d917e8bcf17667e7fc8d7293dc7adbf36729))
- Bump vite in /apogee-extension in the npm-minor-patch group (#775) ([aa7e052](https://github.com/darshi1337/apogee/commit/aa7e052aed958b2b59c377566defc42dc38a0693))
- Bump the npm-minor-patch group in /apogee-extension with 3 updates (#780) ([e065125](https://github.com/darshi1337/apogee/commit/e06512547d2b41778bf8aa742bb988832494635f))
- Bump addons-linter (#782) ([f537c4d](https://github.com/darshi1337/apogee/commit/f537c4d1526ef0c0f0edc90d5c375b756721240d))
- Make all-sites host access optional (#722) (#781) ([6f902b2](https://github.com/darshi1337/apogee/commit/6f902b2ecce9eba0490d112f50722af6da7a59a7))
- Bump globals in /apogee-extension in the npm-minor-patch group (#789) ([1c5efab](https://github.com/darshi1337/apogee/commit/1c5efabddc1df86fbcfbd991f2c1c261b9c8da3b))
- Bump actions/setup-node (#790) ([56374cb](https://github.com/darshi1337/apogee/commit/56374cbe676218ed8cbc942f670aff2e105eacc9))
- Omit session cookies on Bilibili metadata fetch (#723) (#794) ([f853149](https://github.com/darshi1337/apogee/commit/f853149a2ae5c5cdeaf93da0f7ebb7a54e21547f))
- Bump web-ext in /apogee-extension in the npm-minor-patch group (#798) ([00c2432](https://github.com/darshi1337/apogee/commit/00c2432e57addf97f140ced8fa190d1c2244bd6a))
- Bump reviewdog/action-actionlint (#799) ([d026aa5](https://github.com/darshi1337/apogee/commit/d026aa55dad1764d56052d23071b67858f2726b3))
- Bump vite in /apogee-extension in the npm-minor-patch group (#800) ([fae5e9a](https://github.com/darshi1337/apogee/commit/fae5e9a7861d0ea3953bb9ac19fdea445dfad87a))
- Announce clear cached data success (#809) (#810) ([005d148](https://github.com/darshi1337/apogee/commit/005d14896fd7446caf8fa527e7303649a6eb061e))
- Remove unreachable IPv6 loopback host [::1] (#808) (#811) ([84f5ff5](https://github.com/darshi1337/apogee/commit/84f5ff534b4bdd3fda5c3038250857de0c06d478))
- Broadcast terminal error on early remote suggestion failures (#807) (#812) ([1bde0fb](https://github.com/darshi1337/apogee/commit/1bde0fbfa1783fe94cb5b45ef49f60fce7921cfd))
- Bump eslint-config-prettier (#821) ([4603abe](https://github.com/darshi1337/apogee/commit/4603abe6531dbc3686ff7e15bc67037d7b728cdb))
- Bump googleapis/release-please-action (#822) ([1888869](https://github.com/darshi1337/apogee/commit/18888690d992e5d0ee542fcd742e8b5c7cd6eeda))
- Strip ports from private host entries (#824) ([cb1457c](https://github.com/darshi1337/apogee/commit/cb1457cbfc832cc3a8c42ac6962b23dba9503ae7))
- Wipe activity audit log with cached data (#829) ([4f667b3](https://github.com/darshi1337/apogee/commit/4f667b3b0e9c43b93ac9e6671ec7b6553b099ea2))
- Redact URL fragments in log messages (#828) ([9803072](https://github.com/darshi1337/apogee/commit/980307251f35c0f87e3268a73dec5c1f3b798231))
- Bump prettier in /apogee-extension in the npm-minor-patch group (#835) ([ddc4985](https://github.com/darshi1337/apogee/commit/ddc4985f432553f5de84b1fead151795658a18ea))
- Bump the github-actions group with 3 updates (#836) ([c53be27](https://github.com/darshi1337/apogee/commit/c53be27f08563501dde2d85a362a0f8fa96e19cc))
- Bump the npm-minor-patch group in /apogee-extension with 2 updates (#846) ([dd4d667](https://github.com/darshi1337/apogee/commit/dd4d6672903f500ce976e6d2dd7a1252cab46189))
- Respect custom PDF text limits (#841) ([ed0b751](https://github.com/darshi1337/apogee/commit/ed0b751af7d1a6c1902a08871842df12d1b04818))
- Sanitize activity audit page titles before storage (#845) ([0af0322](https://github.com/darshi1337/apogee/commit/0af0322e73a31dd3e5d43ac5dc335f42b93706e2))
- Keep remote consent checkboxes in sync after failures (#838) (#850) ([6da2ebe](https://github.com/darshi1337/apogee/commit/6da2ebe3f2d78bf0967f1bf6b50494a03fe4ee18))
- Bump the npm-minor-patch group in /apogee-extension with 3 updates (#866) ([8a31036](https://github.com/darshi1337/apogee/commit/8a31036727cbfdcf42d0c59059f7241cefd65480))
- Bump reviewdog/action-actionlint (#867) ([dd0a6a0](https://github.com/darshi1337/apogee/commit/dd0a6a0e7c3e41ddd0305a6677ee9557244ecbfb))
- Bump the github-actions group with 3 updates (#871) ([7933bd7](https://github.com/darshi1337/apogee/commit/7933bd7b46dcb482990034725cc35056db717f00))
- Bump actions/upload-pages-artifact (#874) ([5cfed29](https://github.com/darshi1337/apogee/commit/5cfed298927379abe4ce75dab3985ba25584fc7c))
- Strip echoed content fences from stored summaries and previews (#885) ([b7db797](https://github.com/darshi1337/apogee/commit/b7db79790d7e61361eea6c92fd0a3d0cf5c55eac))
- Wrap chip buttons into grid at narrow side-panel widths (#887) ([410ce45](https://github.com/darshi1337/apogee/commit/410ce453eb9f3e80dd46925bfc32168a94213de8))
- Force 2x2 chip grid in side panel (#889) ([83370f3](https://github.com/darshi1337/apogee/commit/83370f3386bccc614af5130663b6c4fae688a54d))
- UI polish — solid hover background and shorter disclosure text (#891) ([ac92e63](https://github.com/darshi1337/apogee/commit/ac92e631732306f0ee9691e00c3588d4248eb13d))

### Changed

- Slow live summary redraws as output grows (#693) ([4841e5f](https://github.com/darshi1337/apogee/commit/4841e5f48fcbcf9d588fc11dbcfc49cbed5c56e5))

### Security

- Scope loopback Origin-strip rule to extension requests (#726) (#742) ([63e4e0c](https://github.com/darshi1337/apogee/commit/63e4e0cc73324225a1a47f86b16f406497b223f8))
- Override css-what to 8.1.0 (GHSA-4x64-245j-54h4) (#801) ([446d571](https://github.com/darshi1337/apogee/commit/446d5710ddcae2d2a50517b3bec3830df4dd00d1))

## [0.2.5](https://github.com/darshi1337/apogee/compare/v0.2.4...v0.2.5) (2026-10-28)


### Added

* Add config download and trim settings copy ([#551](https://github.com/darshi1337/apogee/issues/551)) ([2c69014](https://github.com/darshi1337/apogee/commit/2c69014c71d9c171d63455dc32d3ab16d3ab4abd))
* Add extract-only copy-text action ([#414](https://github.com/darshi1337/apogee/issues/414)) ([#449](https://github.com/darshi1337/apogee/issues/449)) ([001c4bd](https://github.com/darshi1337/apogee/commit/001c4bd16d7364acb32e9a1526170b97060301d0))
* Effective-config view with keys hidden ([#461](https://github.com/darshi1337/apogee/issues/461)) ([ebceca6](https://github.com/darshi1337/apogee/commit/ebceca6cf9d39aa5827bb1f3f39ba8168c6d1e85))
* Locale catalog check in CI plus shared glossary ([#465](https://github.com/darshi1337/apogee/issues/465)) ([6f5cb78](https://github.com/darshi1337/apogee/commit/6f5cb7840d12723ff440d7bc7dc089f79deddde6))
* Provider fallback chain across engines ([#459](https://github.com/darshi1337/apogee/issues/459)) ([1a2f83b](https://github.com/darshi1337/apogee/commit/1a2f83b3dc02689366b5ae5165ec04e8f2e741db))
* Rules-based engine selection by input kind and context size ([#437](https://github.com/darshi1337/apogee/issues/437)) ([#482](https://github.com/darshi1337/apogee/issues/482)) ([f42ec94](https://github.com/darshi1337/apogee/commit/f42ec94b8455c85295f4ab6dd478d283f868cd1d))
* Show stage progress and elapsed time in run metrics ([#442](https://github.com/darshi1337/apogee/issues/442)) ([b28a74f](https://github.com/darshi1337/apogee/commit/b28a74f14137d83c31ccaadab925d6b10be93866))


### Fixed

* **background:** Keep the summary when the content cache write fails ([#495](https://github.com/darshi1337/apogee/issues/495)) ([#524](https://github.com/darshi1337/apogee/issues/524)) ([4ebfb02](https://github.com/darshi1337/apogee/commit/4ebfb02fae6941b5f54ace3a58bdf9d3f6d74600))
* Cap selected text at the pasted-text ceiling ([#471](https://github.com/darshi1337/apogee/issues/471)) ([#481](https://github.com/darshi1337/apogee/issues/481)) ([965f5d6](https://github.com/darshi1337/apogee/commit/965f5d6e6a8c13704eb94d53c92549bd62ac63ae))
* Clamp sub-minute STREAM_CLEANUP alarm delays to Chrome's minimum ([#447](https://github.com/darshi1337/apogee/issues/447)) ([07fa5f5](https://github.com/darshi1337/apogee/commit/07fa5f51db1dce8d70fecbc14dc1644ec205bbc6))
* Clear a stale focus keyword on a fresh open on a new page ([#413](https://github.com/darshi1337/apogee/issues/413)) ([#446](https://github.com/darshi1337/apogee/issues/446)) ([cb26b44](https://github.com/darshi1337/apogee/commit/cb26b44f836b7f2116d7cc49ba388abf3493577c))
* Disconnect offscreen ports on cancel via shared helper ([ea6a38a](https://github.com/darshi1337/apogee/commit/ea6a38abb5e8ad825c2ff98f537313506455a35f))
* Disconnect offscreen ports on cancel via shared helper ([7e43a98](https://github.com/darshi1337/apogee/commit/7e43a9847adbc028a3faed74d59810e517430461))
* Do not read the single-tab prompts key when restoring a multi-tab summary ([#494](https://github.com/darshi1337/apogee/issues/494)) ([d08f872](https://github.com/darshi1337/apogee/commit/d08f8724ca8417635e710698ae78aa853c10c3ee))
* Empty multi-tab short-circuits with nothing-to-summarize ([#468](https://github.com/darshi1337/apogee/issues/468)) ([163e47b](https://github.com/darshi1337/apogee/commit/163e47b09309a272ed0a0722d6c11657a54780d9))
* Empty multi-tab short-circuits with nothing-to-summarize ([#468](https://github.com/darshi1337/apogee/issues/468)) ([ec7c36e](https://github.com/darshi1337/apogee/commit/ec7c36ee2340ffd16861bed887cc7427387099a0))
* End stream on settings-load failure ([#466](https://github.com/darshi1337/apogee/issues/466)) ([#474](https://github.com/darshi1337/apogee/issues/474)) ([6a245b4](https://github.com/darshi1337/apogee/commit/6a245b4a4d2f7e2af5be36ed9c4bb3fca2f8a434))
* Evict pending finalizes without timestamp and document lazy TTL ([#342](https://github.com/darshi1337/apogee/issues/342)) ([e3b89c3](https://github.com/darshi1337/apogee/commit/e3b89c3371f5bbdfaf0d82a338a20baa54c77782))
* Expire stream subscribers on cleanup ([cdf59ee](https://github.com/darshi1337/apogee/commit/cdf59ee98fd8f79026f49498a48ac62acf99cadc))
* Expire stream subscribers on cleanup ([#386](https://github.com/darshi1337/apogee/issues/386)) ([fa56fae](https://github.com/darshi1337/apogee/commit/fa56fae2edadbdb4863da8068bd5e8f312a2dde1))
* Guard summarizeActivePage against double-click runs ([#554](https://github.com/darshi1337/apogee/issues/554)) ([a45259a](https://github.com/darshi1337/apogee/commit/a45259a2b2097beb4fdb3cc5d2afa110be56f15e))
* Honor focusKeyword in video summarize path ([8c2593e](https://github.com/darshi1337/apogee/commit/8c2593edbc6e1617a18dc25c65bbe9e2dbf1cf7a))
* Honor focusKeyword in video summarize path ([#388](https://github.com/darshi1337/apogee/issues/388)) ([0276c1e](https://github.com/darshi1337/apogee/commit/0276c1eca211c1fc0e7e46a237260f765d923c87))
* Keep aborted multi-tab runs silent ([#468](https://github.com/darshi1337/apogee/issues/468)) ([d6bd87e](https://github.com/darshi1337/apogee/commit/d6bd87ed9c44ebd2b7d879f6df21a4bc12f9cd4f))
* Map internal errors to plain messages in model bar, PDF, file and host notes ([#470](https://github.com/darshi1337/apogee/issues/470)) ([#493](https://github.com/darshi1337/apogee/issues/493)) ([b67c1c3](https://github.com/darshi1337/apogee/commit/b67c1c368fe2a6aee4902df88de093a65c6a19ff))
* Pass translationEngine in llama.cpp suggest path ([#411](https://github.com/darshi1337/apogee/issues/411)) ([712b300](https://github.com/darshi1337/apogee/commit/712b3003f4c0464eaa88a2a0265c115ce4ac0c19))
* Rebuild prompts key when restoring multi-tab summary ([#494](https://github.com/darshi1337/apogee/issues/494)) ([c2977bb](https://github.com/darshi1337/apogee/commit/c2977bba2dff1108bbd6fba2e5afb9f620de1fdb))
* Rebuild prompts key when restoring multi-tab summary ([#494](https://github.com/darshi1337/apogee/issues/494)) ([578d3b8](https://github.com/darshi1337/apogee/commit/578d3b863454efdf3c63abce5bceb0e25a694dd2))
* Reject unsupported file uploads ([#472](https://github.com/darshi1337/apogee/issues/472)) ([#480](https://github.com/darshi1337/apogee/issues/480)) ([8035fa7](https://github.com/darshi1337/apogee/commit/8035fa7668fcce1b148ef2875c070d6df8e90de8))
* **release:** Keep pre-1.0 feature commits on patch versions ([#558](https://github.com/darshi1337/apogee/issues/558)) ([78faf65](https://github.com/darshi1337/apogee/commit/78faf65c96042b4b4664179eec660cc5e9a71a45))
* Report run-expired guidance when opening an expired stream ([#473](https://github.com/darshi1337/apogee/issues/473)) ([#492](https://github.com/darshi1337/apogee/issues/492)) ([a4f34bd](https://github.com/darshi1337/apogee/commit/a4f34bd1b77d92a9f548f5ecdc9c6afa3a674948))
* Scope suggest-questions-bg cache key by focusKeyword ([#392](https://github.com/darshi1337/apogee/issues/392)) ([b88e867](https://github.com/darshi1337/apogee/commit/b88e86744b8d310148c22c159f877074a307dfdc))
* Scope suggest-questions-bg cache key by focusKeyword ([#392](https://github.com/darshi1337/apogee/issues/392)) ([4ddcc9a](https://github.com/darshi1337/apogee/commit/4ddcc9a9d82a8f6be1902fba2e20a9752c75e394))
* Settings language, custom instructions and private hosts fields have accessible names ([#549](https://github.com/darshi1337/apogee/issues/549)) ([#572](https://github.com/darshi1337/apogee/issues/572)) ([15b8a80](https://github.com/darshi1337/apogee/commit/15b8a80e7b87735c1b81ab474385b5a6aba4e56a))
* Show empty-result fault on blank summary output ([#467](https://github.com/darshi1337/apogee/issues/467)) ([#479](https://github.com/darshi1337/apogee/issues/479)) ([e53e164](https://github.com/darshi1337/apogee/commit/e53e16409d8f5d5ab0b9c84c7eebd06247ac9f3d))
* Show focus keyword for video and discussion, gate cache on multi-tab only ([03fdf7d](https://github.com/darshi1337/apogee/commit/03fdf7d53e2c9c76d0c80dbb7808d56b39c4e6fe))
* Show focus keyword for video and discussion, gate cache on multi-tab only ([#390](https://github.com/darshi1337/apogee/issues/390)) ([4c42680](https://github.com/darshi1337/apogee/commit/4c42680910e121683ee2f7027427fdb3bf70969d))
* Skip multi-tab ready notification when view state is not saved ([#496](https://github.com/darshi1337/apogee/issues/496)) ([f63ce80](https://github.com/darshi1337/apogee/commit/f63ce809bc51ce8629296e869ebb17869eaa3c44))
* Skip multi-tab ready notification when view state is not saved ([#496](https://github.com/darshi1337/apogee/issues/496)) ([1bb1398](https://github.com/darshi1337/apogee/commit/1bb1398e9c60be15af181e53c7bf07ff3720ec08))
* **stream-cleanup:** Schedule cleanup when local streams are created ([#544](https://github.com/darshi1337/apogee/issues/544)) ([#564](https://github.com/darshi1337/apogee/issues/564)) ([9f53a0e](https://github.com/darshi1337/apogee/commit/9f53a0e1d36986a9ccceaba85eb18394b9a8728f))
* **suggest-questions:** Align prompts cache keys across UI and background ([#497](https://github.com/darshi1337/apogee/issues/497)) ([#555](https://github.com/darshi1337/apogee/issues/555)) ([41a0d94](https://github.com/darshi1337/apogee/commit/41a0d94d1f14b69319845f2c17c82e7479a0399a))
* **suggest-questions:** Scope prompts cache by response format ([#498](https://github.com/darshi1337/apogee/issues/498)) ([#566](https://github.com/darshi1337/apogee/issues/566)) ([9cfaa6f](https://github.com/darshi1337/apogee/commit/9cfaa6fb2d3f1dc19158fb3e1c63af4ea7c0cf4c))
* **suggest-questions:** Use focus and instructions in fresh prompts ([#498](https://github.com/darshi1337/apogee/issues/498)) ([#523](https://github.com/darshi1337/apogee/issues/523)) ([dd677bc](https://github.com/darshi1337/apogee/commit/dd677bc9a94df8e60daa8401b7243bbc911ddcee))
* Surface offscreen-ready timeout error via shared withTimeout ([b8a3cb4](https://github.com/darshi1337/apogee/commit/b8a3cb47361ba11be9ed67b47ca3d448272ed9fc))
* Surface offscreen-ready timeout error via shared withTimeout ([f8d8a3e](https://github.com/darshi1337/apogee/commit/f8d8a3ecc1858de0ac8704f04f22c76e2ab440db))


### Changed

* Build history embeddings on demand ([#571](https://github.com/darshi1337/apogee/issues/571)) ([cf82d64](https://github.com/darshi1337/apogee/commit/cf82d649f89868b5c2b5e7ab5e67b49dba3bb24f))

## [0.2.4](https://github.com/darshi1337/apogee/compare/v0.2.3...v0.2.4) (2026-10-05)

### Fixed

- Add maxlength to llamaModelInput from MODEL_NAME_MAX_CHARS ([#339](https://github.com/darshi1337/apogee/issues/339)) ([1a88d72](https://github.com/darshi1337/apogee/commit/1a88d72535ebfb872fe05c7129268f46299b4a51))
- Address review on [#383](https://github.com/darshi1337/apogee/issues/383) - helper body test, placement, privacy box ([db7e532](https://github.com/darshi1337/apogee/commit/db7e532aa78e6e800eb23e753eae02477dd9e4fd))
- Apply focus keyword to discussion summaries ([c9331f3](https://github.com/darshi1337/apogee/commit/c9331f30f51d799660fb42a96f7ec1f13a8afe38))
- Apply focus keyword to discussion summaries ([8c10805](https://github.com/darshi1337/apogee/commit/8c1080558a567441117d09b82a02f113bb883cd4))
- **background:** Cancel offscreen stream when relay popup disconnects ([9c04f91](https://github.com/darshi1337/apogee/commit/9c04f913651d1e72b7598257ee1954e59c13dafb))
- **background:** Cancel offscreen stream when relay popup disconnects ([6645c5f](https://github.com/darshi1337/apogee/commit/6645c5f2c22a441cd3f2b6e832e4c00ddbc3527f))
- No persisted credentials in contributors sync, use loop var ([e82d41b](https://github.com/darshi1337/apogee/commit/e82d41bb9b6bf92a0adb8551c3b34677757877df))
- Rebase-and-retry sync pushes to survive bot races ([40ea861](https://github.com/darshi1337/apogee/commit/40ea861ceedcab39948e2b30f999bf159ae98752))
- Sign release artifacts from repo root, wire scorecard token ([5484e74](https://github.com/darshi1337/apogee/commit/5484e744ed16d07bd624f5ed25dd690a831049c2))
- Sign release artifacts from repo root, wire scorecard token ([030f115](https://github.com/darshi1337/apogee/commit/030f115b23f423b4b708c9e36cf6146c2867d12e))
- Sync contributors wall on every main push, weekly schedule ([cbfe0f5](https://github.com/darshi1337/apogee/commit/cbfe0f5aadffc2b4f4be85f882bd5317f8c025da))
- **ui:** Pass focusKeyword to cache key functions on restore path ([#391](https://github.com/darshi1337/apogee/issues/391)) ([775d581](https://github.com/darshi1337/apogee/commit/775d581e0a92576a359cc58dbb88c9f7f3a938be))
- **ui:** Pass focusKeyword to cache key functions on restore path ([#391](https://github.com/darshi1337/apogee/issues/391)) ([5444aa6](https://github.com/darshi1337/apogee/commit/5444aa6ea8b542b39329143383bffdd84b37eb81))

## [0.2.3](https://github.com/darshi1337/apogee/compare/v0.2.2...v0.2.3) (2026-10-01)

### Added

- Auto-sync readme contributors wall with scheduled workflow ([62e1cff](https://github.com/darshi1337/apogee/commit/62e1cff94da2285ae0f24619fc27cfb3e961f855))

### Fixed

- **#338:** [chore] Prefix debugLog output with [apogee] ([1962a41](https://github.com/darshi1337/apogee/commit/1962a41bd4a05c2150c66200b019dc054426fce4))
- **#340:** [test] Reuse createCollectingPort in attachToStream.test.js ([628fddd](https://github.com/darshi1337/apogee/commit/628fddd4a80d7bf6f192b1cb775700105c5dbb57))
- **#344:** [chore] Name the language-detect sample-size constant ([c1c2760](https://github.com/darshi1337/apogee/commit/c1c2760d1e648dcf8c08e35602f45b2cff9bf55f))
- **#349:** [bug] Skip empty chunk broadcast at text cap ([c45e699](https://github.com/darshi1337/apogee/commit/c45e699833e94bce3b0dfd3baed822021f39e5fa))
- **#353:** [docs] Clarify broad host permission wording ([21032ac](https://github.com/darshi1337/apogee/commit/21032acda0ca57ec31705b270479c4ff1f47d5c8))
- Bump fast-uri to ^3.1.7 to patch GHSA-58mr-gqgx-xq4g ([c807ca1](https://github.com/darshi1337/apogee/commit/c807ca14c4b6ceb7793e0cbb5c5f04ec4e38ceea))
- Byte-aware storage eviction and atomic past-summary delete ([a7fca12](https://github.com/darshi1337/apogee/commit/a7fca12d6b94a8fb43604d86ebd582799643db89))
- Byte-aware storage eviction and atomic past-summary delete ([4a62ecc](https://github.com/darshi1337/apogee/commit/4a62ecc5321f1bba94f27e06fb852d10990a76ad))
- Disconnect unknown service worker ports ([#341](https://github.com/darshi1337/apogee/issues/341)) ([c420639](https://github.com/darshi1337/apogee/commit/c42063993c88b89063983d3ad5e0c0d5cfebe9da))
- Disconnect unknown service-worker ports ([9bfb8b9](https://github.com/darshi1337/apogee/commit/9bfb8b93fd3ae5551a2affb72ad1eecbb09b5360))
- Gate focus keyword on page-type support ([#319](https://github.com/darshi1337/apogee/issues/319)) ([04292e9](https://github.com/darshi1337/apogee/commit/04292e919ef4b776b0789e0a9e4dfefddbc024ef))
- Gate focus keyword on page-type support ([#319](https://github.com/darshi1337/apogee/issues/319)) ([be281c9](https://github.com/darshi1337/apogee/commit/be281c9ed19aeda65021b2ef5c546cc667d63dd7))
- Patch brace-expansion and undici transitive vulnerabilities ([ca9e36d](https://github.com/darshi1337/apogee/commit/ca9e36d0c51fe9da8764d88f53bf4783ff3e6905))
- Patch brace-expansion and undici transitive vulnerabilities ([782c568](https://github.com/darshi1337/apogee/commit/782c568fd8c4a6851860b942bd711da9df637c13))
- Resolve [#338](https://github.com/darshi1337/apogee/issues/338) [chore] Prefix debugLog output with [apogee] ([c364b24](https://github.com/darshi1337/apogee/commit/c364b244b723dbaae6e2fc7aff33cd5677f61a2f))
- Resolve [#340](https://github.com/darshi1337/apogee/issues/340) [test] Reuse createCollectingPort in attachToStre... ([d73f529](https://github.com/darshi1337/apogee/commit/d73f52916f0e5266fc7087184f0d813202c7cdb8))
- Resolve [#344](https://github.com/darshi1337/apogee/issues/344) [chore] Name the language-detect sample-size cons... ([5074322](https://github.com/darshi1337/apogee/commit/507432281b92cfb5c732db44fa14f474ae0fda3d))
- Resolve [#349](https://github.com/darshi1337/apogee/issues/349) [bug] Skip empty chunk broadcast at text cap ([ba3bee6](https://github.com/darshi1337/apogee/commit/ba3bee6c48d24905ad2a50557c8dcb5ae4745ac6))
- Resolve [#353](https://github.com/darshi1337/apogee/issues/353) [docs] Clarify broad host permission wording ([221ed69](https://github.com/darshi1337/apogee/commit/221ed69c5abbb0f1b29e8405ebb7669866cd322f))
- Self-host contributor badge svgs in readme ([4c284bd](https://github.com/darshi1337/apogee/commit/4c284bd89cbfc17ccf9d0f54c69ca7caa7579f14))
- Self-host readme badges so every badge renders ([0542b04](https://github.com/darshi1337/apogee/commit/0542b04dacf91fa53f283757105e6bf419dc9b32))
- Sliding stream expiry so long summaries survive cleanup ([c17549c](https://github.com/darshi1337/apogee/commit/c17549cc15d2fc3ae6ff5102941f31198ddc2543))
- Sliding stream expiry so long summaries survive cleanup ([c2ad363](https://github.com/darshi1337/apogee/commit/c2ad363c6a3be137c9e3dcd351d5448983a70df1))
- Sync input maxlengths from JS caps ([b9f4413](https://github.com/darshi1337/apogee/commit/b9f44135cdcb4b59e17042603bff19a8bea19e3e))
- Sync input maxlengths from JS caps ([#320](https://github.com/darshi1337/apogee/issues/320)) ([642169a](https://github.com/darshi1337/apogee/commit/642169a8510b2582aa9a57113b77a96c248e0230))
- Translate focus keyword input ([#348](https://github.com/darshi1337/apogee/issues/348)) ([3152461](https://github.com/darshi1337/apogee/commit/3152461f6adf4c040cc7f0c6e62c6d8101056340))
- Translate focus keyword input ([#348](https://github.com/darshi1337/apogee/issues/348)) ([390dc22](https://github.com/darshi1337/apogee/commit/390dc227bc4687a6d71df543b966ee58d21d175a))
- Trap dialog focus and throttle announcer ([#315](https://github.com/darshi1337/apogee/issues/315)) ([4ddbc31](https://github.com/darshi1337/apogee/commit/4ddbc319af73afd52a00cf92926593f177bccccd))
- Trap dialog focus and throttle announcer ([#315](https://github.com/darshi1337/apogee/issues/315)) ([#375](https://github.com/darshi1337/apogee/issues/375)) ([d14c917](https://github.com/darshi1337/apogee/commit/d14c9172168e8e70b45af2c91c82679840280161))
- Use static shields for contributor badges in readme ([bfcc1f4](https://github.com/darshi1337/apogee/commit/bfcc1f45cb84a0e455110d38a8843e417ac7576b))

## [0.2.2](https://github.com/darshi1337/apogee/compare/v0.2.1...v0.2.2) (2026-09-21)

### Added

- Add arXiv abstract extractor ([#93](https://github.com/darshi1337/apogee/issues/93)) ([282a1cb](https://github.com/darshi1337/apogee/commit/282a1cb57614d57ebe9ffd030b739756e907add2))
- Add JSON export for summaries ([7834712](https://github.com/darshi1337/apogee/commit/7834712c734e3dbc915e65997c0dec4d76ea3241))
- Add JSON export for summaries ([7e105bf](https://github.com/darshi1337/apogee/commit/7e105bf6d94b7dd0d46417e3860d33c889e72359))
- Add optional Chrome side panel ([f26b78f](https://github.com/darshi1337/apogee/commit/f26b78fd6294bfa6943e232f0aa36c5fc30ec308))
- Add plain-text summary export ([109ea9b](https://github.com/darshi1337/apogee/commit/109ea9bec78d245c8c6946c1c2f29a5fcd4d2e0f))
- Add plain-text summary export ([dd90692](https://github.com/darshi1337/apogee/commit/dd90692dc7f25e7189a991afaff8b196b3b12913))
- **background:** Route llama.cpp jobs through the service worker ([33385e3](https://github.com/darshi1337/apogee/commit/33385e37dfc2ff5b44460389f41793df3ede93c9))
- **background:** Route llama.cpp jobs through the service worker (PR 5 of 7 planned PRs for [#91](https://github.com/darshi1337/apogee/issues/91)) ([14ef283](https://github.com/darshi1337/apogee/commit/14ef28304e6a9ee42597f43ac1901ae6cbd69866))
- **content:** Enforce Shadow DOM encapsulation for content script overlays ([8c029f0](https://github.com/darshi1337/apogee/commit/8c029f013b2d43ede7dff220d19b5519e48384cf))
- **engines:** Add llama.cpp client for llama-server ([b2e9981](https://github.com/darshi1337/apogee/commit/b2e9981f11fb54041e41042db9e9cbc8bd44997b))
- **engines:** Add llama.cpp client for llama-server ([4bf6548](https://github.com/darshi1337/apogee/commit/4bf65481247f3fce1b29689c7145f4c83c397381))
- **engines:** Let a reported context window override the model-name guess ([3beb1df](https://github.com/darshi1337/apogee/commit/3beb1dfb17b5b67e2e9ef707e0c35f9756bd79b9))
- **engines:** Register llama.cpp as a selectable provider ([b5cd826](https://github.com/darshi1337/apogee/commit/b5cd8263c433c666d2df522448fd1bed2127cd33))
- **engines:** Register llama.cpp as a selectable provider (PR 4 of 7 planned PRs for [#91](https://github.com/darshi1337/apogee/issues/91)) ([8f0ad02](https://github.com/darshi1337/apogee/commit/8f0ad029a218a3895f25065c35a4aab790d6a929))
- **engines:** Support llama-server's --api-key in the llama.cpp client ([36ae980](https://github.com/darshi1337/apogee/commit/36ae980e8e60224797ea3325a0d1ca1fa61e5371))
- **extension:** Default to Opus translation engine and wire for Ollama (Closes [#89](https://github.com/darshi1337/apogee/issues/89)) ([7586e44](https://github.com/darshi1337/apogee/commit/7586e44cd1e191f16d705c329626eb0cfca4d932))
- **extractor:** Add GitLab issue and merge request extractor ([2e8baf2](https://github.com/darshi1337/apogee/commit/2e8baf2fb6fb6377131c6555fdac849f3a6fea02))
- **extractor:** Route GitLab pages through extractor ([d5d57ea](https://github.com/darshi1337/apogee/commit/d5d57ea6e7c56b23787499789b698d8cd33a1ab3))
- **extractors:** Add Bluesky thread extractor ([#147](https://github.com/darshi1337/apogee/issues/147)) ([8cd89be](https://github.com/darshi1337/apogee/commit/8cd89be693e7dd6f439386e4ff9f92c054228b4a))
- **extractors:** Add Bluesky thread extractor ([#147](https://github.com/darshi1337/apogee/issues/147)) ([6c989bb](https://github.com/darshi1337/apogee/commit/6c989bbdd33bde9bf213cb7a99918382e1e82de3))
- **extractors:** Add Dev.to article extractor ([#169](https://github.com/darshi1337/apogee/issues/169)) ([64e2f3d](https://github.com/darshi1337/apogee/commit/64e2f3d665b5532c38788e4cd5950a54984c5c1a))
- **extractors:** Add Discourse forum extractor ([#33](https://github.com/darshi1337/apogee/issues/33)) ([65074ca](https://github.com/darshi1337/apogee/commit/65074ca348d71071aa72f6c7b4fcd373eada13e8))
- **extractors:** Add Lemmy post extractor ([#32](https://github.com/darshi1337/apogee/issues/32)) ([b221cef](https://github.com/darshi1337/apogee/commit/b221cefad1947a59e5e056abbc523f6fa8494df5))
- **extractors:** Add Mastodon thread extractor ([#31](https://github.com/darshi1337/apogee/issues/31)) ([a6dcfce](https://github.com/darshi1337/apogee/commit/a6dcfceb0517a63f48eafa2e3e2dcf5975dee546))
- **extractors:** Add Stack Overflow question extractor ([5cfa34b](https://github.com/darshi1337/apogee/commit/5cfa34b093854d09642e6c787b75ba699c5ba6c5))
- **firefox:** Bring on-device RAG retrieval and Q&A to Firefox (Fixes [#99](https://github.com/darshi1337/apogee/issues/99)) ([ef83f78](https://github.com/darshi1337/apogee/commit/ef83f7862b72e41e24e02a81f2a32d7710ab2772))
- **i18n:** Localize popup via chrome.i18n framework ([e8e1e07](https://github.com/darshi1337/apogee/commit/e8e1e07b320fa5eff1c98f6026eea15487b2de24))
- **i18n:** Localize popup via chrome.i18n framework ([6780eb7](https://github.com/darshi1337/apogee/commit/6780eb7bf681182894c6292833f92440d31955e7)), closes [#247](https://github.com/darshi1337/apogee/issues/247)
- Inject GitLab extractor ([bf94a7c](https://github.com/darshi1337/apogee/commit/bf94a7c2aa564443fe3c4b1b0f70095728d0bf3d))
- **multitab:** Add multi-tab batch summarization via context menu ([#116](https://github.com/darshi1337/apogee/issues/116)) ([58686aa](https://github.com/darshi1337/apogee/commit/58686aa54ac15051442651b518207d9f5f0ed34e))
- **permissions:** Migrate domain permissions to optional_host_permissions and on-demand prompts ([#115](https://github.com/darshi1337/apogee/issues/115)) ([de8f856](https://github.com/darshi1337/apogee/commit/de8f85643dd6f7aabbfd4739d030bfb30ed11573))
- Polish summary export and past-summaries actions ([9e314af](https://github.com/darshi1337/apogee/commit/9e314af5aa34d07951ad991c8e93dc7d1f705138))
- **popup:** Add a responsive Chrome side panel ([bce137e](https://github.com/darshi1337/apogee/commit/bce137ef93062f2df0bb3c48da7be788d1ea7527))
- **popup:** Add the llama.cpp provider to Settings ([3e0240a](https://github.com/darshi1337/apogee/commit/3e0240a296c4e5a6d5b89c2e337232ad55852144))
- **popup:** Improve summary and ask views ([5c3faf1](https://github.com/darshi1337/apogee/commit/5c3faf1ee5d935e9d8c2dcadf8f2a75809afc6d6))
- **popup:** Show tokens/sec while a summary or answer streams ([4889147](https://github.com/darshi1337/apogee/commit/4889147c2975da5c4e91c2ad01baf7609dc773ff))
- **popup:** Show tokens/sec while a summary or answer streams ([c924292](https://github.com/darshi1337/apogee/commit/c924292ad872fd5688aaa57c7ddb328e115f9ce5))
- **popup:** Support PDF and DOCX uploads ([dadc18c](https://github.com/darshi1337/apogee/commit/dadc18c70740ffe66ab554902a3e5f526429206c))
- **privacy:** Add Activity & Privacy Audit View to verify local execution (Fixes [#113](https://github.com/darshi1337/apogee/issues/113)) ([18eabc1](https://github.com/darshi1337/apogee/commit/18eabc14bdc9359f6a51527145be0db7a2f6d561))
- **privacy:** Refactor host permissions to optional and enforce on-demand access ([#94](https://github.com/darshi1337/apogee/issues/94)) ([206bec0](https://github.com/darshi1337/apogee/commit/206bec0df22a1c6fea829951b2e6dba5cc221946))
- **retrieval:** Add on-device semantic search for saved summaries ([#9](https://github.com/darshi1337/apogee/issues/9)) ([3f670f6](https://github.com/darshi1337/apogee/commit/3f670f6c5ad0529e06fbd6cea34732bf5c12bf48))
- **side-panel:** Add sharp-cornered paste text and upload file quick action buttons ([8ce6807](https://github.com/darshi1337/apogee/commit/8ce6807105bdc49233dbe538464cc50dd371786f))
- **sidepanel:** Conditionally hide Open in side panel button when panel is open for tab ([685e8f8](https://github.com/darshi1337/apogee/commit/685e8f8ce42f8e0503e3950884841ac60ebfd37a))
- Summarize selected text from shared UI ([6fdeef8](https://github.com/darshi1337/apogee/commit/6fdeef87ccd56f28ffc4e2214f49088e665f69cd))
- **summarize:** Add per-page focus keyword ([a590c4a](https://github.com/darshi1337/apogee/commit/a590c4a2ddf3a5fdca2957f4e0ec3e038a2042f6))
- **summarize:** Add per-page focus keyword ([#161](https://github.com/darshi1337/apogee/issues/161)) ([1560098](https://github.com/darshi1337/apogee/commit/1560098b6711315a3105949fc3ec06d697287eee))
- **summarize:** Hierarchical map-reduce for long inputs ([#148](https://github.com/darshi1337/apogee/issues/148)) ([a6a9e8c](https://github.com/darshi1337/apogee/commit/a6a9e8cf37f94cacd6385c1f0d21012942ad7ecc))
- **summarize:** Hierarchical map-reduce for long inputs ([#148](https://github.com/darshi1337/apogee/issues/148)) ([1a9ec08](https://github.com/darshi1337/apogee/commit/1a9ec083a9da86e3eb19f50a1a696a8bebeaf340))
- **ux:** Add keyboard shortcut to open extension popup ([04981e5](https://github.com/darshi1337/apogee/commit/04981e55b2d7bec882acafa4a13722360a00fd32)), closes [#96](https://github.com/darshi1337/apogee/issues/96)

### Fixed

- Add delete button for past summaries ([dd24feb](https://github.com/darshi1337/apogee/commit/dd24feb411630af2c21053980e698db081a0c9c3))
- Add delete button for past summaries(fixes [#176](https://github.com/darshi1337/apogee/issues/176)) ([c631fe5](https://github.com/darshi1337/apogee/commit/c631fe52dd60257b91c48468cce76d1d91af031c))
- Address review nits for notification cap ([#252](https://github.com/darshi1337/apogee/issues/252)) ([c5fc538](https://github.com/darshi1337/apogee/commit/c5fc53804125d12aa108ad0a26b40ff9e6d1b6f2))
- Audit batch [#205](https://github.com/darshi1337/apogee/issues/205), [#206](https://github.com/darshi1337/apogee/issues/206), [#209](https://github.com/darshi1337/apogee/issues/209), [#210](https://github.com/darshi1337/apogee/issues/210), [#211](https://github.com/darshi1337/apogee/issues/211), [#212](https://github.com/darshi1337/apogee/issues/212) ([1442468](https://github.com/darshi1337/apogee/commit/144246899faf97a6482799d78ce4a8cec4f9f6ff))
- Audit follow-ups (chapter-title injection, llama validation, dead getter) ([afcc92a](https://github.com/darshi1337/apogee/commit/afcc92adc5a43b05bc956e0ce3890de0ccb5f251))
- Audit LOWs (sender guards, offscreen tab gate, port validation) ([32e4f9a](https://github.com/darshi1337/apogee/commit/32e4f9a8b0c0a0147a923be715c9b2bd21944c52))
- Audit LOWs (strict sender reject, port tab scoping) ([2dc743e](https://github.com/darshi1337/apogee/commit/2dc743e40c843e2c0d725478f062fef35511d0b9))
- Await finalize path, preserve text and surface error on storage failure ([317e05c](https://github.com/darshi1337/apogee/commit/317e05c9240c278b538e588d779ffb35ea7a1e52))
- Await finalize path, preserve text and surface error on storage failure ([9496893](https://github.com/darshi1337/apogee/commit/949689392b7e4e90f19fe0d442ce5acab46ccc4e))
- **background:** Give an actionable message when a loopback host fails validation ([1f1d6de](https://github.com/darshi1337/apogee/commit/1f1d6de60c07bf35266aa32f2be972e363eda448))
- **background:** Give an actionable message when a loopback host fails validation ([3b7252c](https://github.com/darshi1337/apogee/commit/3b7252c981e282af39cdcb85023589f052a0114e))
- **background:** Make empty-content summarize branches throw instead of silently returning ([bf569a5](https://github.com/darshi1337/apogee/commit/bf569a5b54de514bac4f55b77bdcfdeccc6ccf86)), closes [#253](https://github.com/darshi1337/apogee/issues/253)
- **background:** Resolve lint issue and update startLocalHttpStream call ([bd8ffee](https://github.com/darshi1337/apogee/commit/bd8ffee712a3b5daf694bed1fe2227c0df20afaa))
- Bound SW/offscreen ingress, cap map chunks and stream text ([#269](https://github.com/darshi1337/apogee/issues/269)) ([6cedfa0](https://github.com/darshi1337/apogee/commit/6cedfa0f9d59325a957a96707a2d51b5cd11b09d))
- Bound SW/offscreen ingress, cap map chunks and stream text ([#269](https://github.com/darshi1337/apogee/issues/269)) ([91f8903](https://github.com/darshi1337/apogee/commit/91f89036bfa60a549806ceef21c673e03baef64f))
- **build:** Fail closed when dev mock guard cannot be stripped ([d50bf9b](https://github.com/darshi1337/apogee/commit/d50bf9b6dc9d1381b63fd4e28fdff29dc25f8b82))
- **build:** Fail closed when dev mock guard cannot be stripped ([ac444c4](https://github.com/darshi1337/apogee/commit/ac444c4e138ca43c59d4c4652fee3c13a518c804))
- Bump addons-linter, guard dist from vulnerable dev-only packages ([d05c326](https://github.com/darshi1337/apogee/commit/d05c32652d4791154ef91e4a0cab110d8e479e3b))
- Bump addons-linter, guard dist from vulnerable dev-only packages ([6927d8a](https://github.com/darshi1337/apogee/commit/6927d8ad45316c0ed302becd2e538f13a25f8f63))
- Bundle pixel-dissolve.svg in extension and cache highlight text index ([740f7ba](https://github.com/darshi1337/apogee/commit/740f7bab341fa5a2dfa940ccf6c87d148849dcfd))
- Bundle pixel-dissolve.svg in extension and cache highlight text index ([d394bef](https://github.com/darshi1337/apogee/commit/d394bef5ac0639d0ef1427cf988ec6bf792de2bc))
- Cap notification message length to prevent truncation ([#252](https://github.com/darshi1337/apogee/issues/252)) ([cb347cf](https://github.com/darshi1337/apogee/commit/cb347cf3284cb00bc6ef34694762c3b0cfb669f7))
- Cap notification message length to prevent truncation ([#252](https://github.com/darshi1337/apogee/issues/252)) ([02e49fb](https://github.com/darshi1337/apogee/commit/02e49fbd24d29832f57e1b3f7d3406cf9846d9e1))
- Cap upload file sizes, bound docx/pdf extraction, align youtube egress docs ([0c47f68](https://github.com/darshi1337/apogee/commit/0c47f68a0cf4b8bbe075e4522bc5c15719a22936))
- Cap upload file sizes, bound docx/pdf extraction, align youtube egress docs (fixes [#184](https://github.com/darshi1337/apogee/issues/184), fixes [#185](https://github.com/darshi1337/apogee/issues/185)) ([316e5ae](https://github.com/darshi1337/apogee/commit/316e5ae78b61bdd42832b40fc841839effb92f94))
- Check for URL-shaped storage keys instead of substring match ([7c25ae2](https://github.com/darshi1337/apogee/commit/7c25ae28b8b4df86e6921d35b64b5b21b57ecd27))
- Close undisclosed github api egress and sensitive audit logging ([ff25e8a](https://github.com/darshi1337/apogee/commit/ff25e8a949c645233499f6928dc09b5165a20923))
- Close undisclosed github api egress and sensitive audit logging (fixes [#180](https://github.com/darshi1337/apogee/issues/180), fixes [#181](https://github.com/darshi1337/apogee/issues/181)) ([0d03d5a](https://github.com/darshi1337/apogee/commit/0d03d5a8ec53c79fedd782eb869ead37bd5d7dbd))
- **context-menus:** Restore eager setup plus onStartup, use shared IDs ([898c81b](https://github.com/darshi1337/apogee/commit/898c81b838543705d601ce45446324bb72e75f84))
- **deps:** Bump adm-zip override to 0.6.1 for GHSA-7q85-xj36-vmfc ([6821665](https://github.com/darshi1337/apogee/commit/6821665916ad7c04b3e9eb0ec944af27a0bdd053))
- **deps:** Bump sharp to 0.35.4 and pin js-yaml to 4.3.2 ([634abd3](https://github.com/darshi1337/apogee/commit/634abd37f9bc11267ca578ec9df4fe4f048c0b7a))
- **deps:** Bump sharp to 0.35.4 and pin js-yaml to 4.3.2 ([3fdfc2b](https://github.com/darshi1337/apogee/commit/3fdfc2bac06eb0aa7c006b271346bae5021c90f1))
- **deps:** Remove redundant shell-quote override ([#190](https://github.com/darshi1337/apogee/issues/190)) ([d707285](https://github.com/darshi1337/apogee/commit/d7072856dfd193609a7f4006e3eece2c0e724dac))
- **deps:** Remove redundant shell-quote override ([#190](https://github.com/darshi1337/apogee/issues/190)) ([6f2081b](https://github.com/darshi1337/apogee/commit/6f2081b72d6ff198fc2d6dcdac40e4de5091a50a))
- **deps:** Remove vulnerable image-size override ([#189](https://github.com/darshi1337/apogee/issues/189)) ([135f400](https://github.com/darshi1337/apogee/commit/135f40040a4bfe8e5f609a76947a16b50d8c80b5))
- **deps:** Remove vulnerable image-size override ([#189](https://github.com/darshi1337/apogee/issues/189)) ([341acca](https://github.com/darshi1337/apogee/commit/341accabd2bff553d8c487588a8f598fee48ad9b))
- **docs:** Accessibility pass on the landing page ([#240](https://github.com/darshi1337/apogee/issues/240)) ([76de301](https://github.com/darshi1337/apogee/commit/76de301c31ab18318843188e319da92766934c94))
- **docs:** Responsive nav and reduced-motion pass ([#241](https://github.com/darshi1337/apogee/issues/241)) ([91de287](https://github.com/darshi1337/apogee/commit/91de287f13d05cafb3296819e0c6f4527cf4dc14))
- **docs:** Responsive nav and reduced-motion pass ([#241](https://github.com/darshi1337/apogee/issues/241)) ([574fc68](https://github.com/darshi1337/apogee/commit/574fc6892755720ccc0d38850308ace475072637))
- Drop dead highlight overlay, rename dev script, add coverage flag ([aa4cb98](https://github.com/darshi1337/apogee/commit/aa4cb9836d79b0e0a7c4625718e9299334e80e84))
- Drop dead highlight overlay, rename dev script, add coverage flag ([e2953e5](https://github.com/darshi1337/apogee/commit/e2953e5ec99c9dea86a986317e72ada417e855dd))
- **engines:** Correct which llama-server endpoints --api-key guards ([6fc6982](https://github.com/darshi1337/apogee/commit/6fc69826f33794a3a8a3d82d7282c0a9091c92fb))
- **engines:** Keep user-facing error messages intact across the stream port ([2ec337a](https://github.com/darshi1337/apogee/commit/2ec337a953c03ad13a277da7c91697600adab270))
- **engines:** Release the response body when a llama.cpp stream ends early ([fcdbf96](https://github.com/darshi1337/apogee/commit/fcdbf96bd289dfc6f6406918683c0f2e43d32aa8))
- Exact hostname match in bilibili subtitle test mock ([22ca001](https://github.com/darshi1337/apogee/commit/22ca00161b9cdf4aab951eb0925ec21a855b1d03))
- **extract:** Add timeout auto-teardown and re-entry cleanup for selection capture ([becf4e7](https://github.com/darshi1337/apogee/commit/becf4e70e221a639fac31a938ff515e414d7d3ae))
- **extract:** Add timeout auto-teardown and re-entry cleanup for selection capture ([8906cfe](https://github.com/darshi1337/apogee/commit/8906cfe5d767e8c6099f85cbf35cde8c5fcd1e7b))
- **extract:** Cover happy-path capture and bound re-entry timer ([820b794](https://github.com/darshi1337/apogee/commit/820b7941903e218de3ef7579b0a4b96388cf4918))
- **extract:** Format selection test with prettier ([95fe713](https://github.com/darshi1337/apogee/commit/95fe713ecf163fbb5cf9d5c436a74f08ff69dd29))
- **extractors:** Handle extractor failures and URL variants ([#309](https://github.com/darshi1337/apogee/issues/309)) ([842c5d7](https://github.com/darshi1337/apogee/commit/842c5d7a84c208809b5ff8bce7d2ca7e1acfad56))
- **extractors:** Polish Bluesky extractor dispatch and score mapping ([72f6329](https://github.com/darshi1337/apogee/commit/72f6329c321501702fd05cdab7ad4a7ebc22c126))
- Fence prompt titles and urls, lock documented permissions ([7c88091](https://github.com/darshi1337/apogee/commit/7c88091467453aadac7a2558fc5f495984cb9b89))
- Fence prompt titles and urls, lock documented permissions (fixes [#182](https://github.com/darshi1337/apogee/issues/182), fixes [#183](https://github.com/darshi1337/apogee/issues/183)) ([daf85b3](https://github.com/darshi1337/apogee/commit/daf85b3d4a7dfd21156d6bef641753cb09bc568f))
- Format diagnostics utility ([8be3902](https://github.com/darshi1337/apogee/commit/8be39024e87a547c60988a724610a56ef9743f3b))
- Format GitLab extractor ([6f4cd9e](https://github.com/darshi1337/apogee/commit/6f4cd9e3cb3b8fcb71bf905a2d9383b30ff46a7a))
- Gate Bluesky fetch behind optional-host permissions; harden markdown renderer ([b598ceb](https://github.com/darshi1337/apogee/commit/b598ceb749858090721a5c368c54d20957792eaa))
- Gate Bluesky fetch behind optional-host permissions; harden markdown renderer ([0c97639](https://github.com/darshi1337/apogee/commit/0c976395bf8d9369e78ffd6b3abd89c2de841fa0))
- Gate multi-tab persist on private hosts, bound prompt to model budget, add cancel signal ([da2a7df](https://github.com/darshi1337/apogee/commit/da2a7dfad3fbf1a0997c83271f8e7d69df06973c))
- Gate multi-tab persist on private hosts, bound prompt to model budget, add cancel signal ([7266c2e](https://github.com/darshi1337/apogee/commit/7266c2e95f591b09eaadc81ec24c482f165c2fde))
- **hardening:** Cap llamaModel free-text input ([2af27dc](https://github.com/darshi1337/apogee/commit/2af27dc302193cada20b9ad0a0e403ebc677f209))
- **hardening:** Cap stream-finished text at finalize boundary ([6272420](https://github.com/darshi1337/apogee/commit/6272420073813fba4e4ec00935f49d6b072715ed))
- **hardening:** Reject tab-originated messages in content listener ([2fbf523](https://github.com/darshi1337/apogee/commit/2fbf5239dbd203ac56be4c0d39d91f35e171b879))
- **hardening:** Reject tab-originated messages in offscreen handler ([dfd8e44](https://github.com/darshi1337/apogee/commit/dfd8e446a45a59753fc0ec3ac8eeb7a39ac92160))
- **hardening:** Reject tab-originated messages in popup listeners ([c5eaf5d](https://github.com/darshi1337/apogee/commit/c5eaf5d076460b4ff5135ca52100911b419be319))
- **hardening:** Reject tab-originated ports in offscreen onConnect ([d303b19](https://github.com/darshi1337/apogee/commit/d303b19249cf3dc90d7b0a0bdb70b08fe6d23dfe))
- **hardening:** Reject tab-originated ports in service-worker onConnect ([f298752](https://github.com/darshi1337/apogee/commit/f2987528877f24b428917f9055c7b6a7d0baac95))
- **hardening:** Schema-validate settings on read ([18895e6](https://github.com/darshi1337/apogee/commit/18895e66dedd6e2c7e6ec99888c3f3a9432af8a1))
- **hardening:** Strict sender reject in content-script listener ([bf91d69](https://github.com/darshi1337/apogee/commit/bf91d69e7ad5fd907240766b7f3d8d11f6c91ab2))
- **hardening:** Strict sender reject in popup listeners ([8ea5090](https://github.com/darshi1337/apogee/commit/8ea5090868afc14de41304e301d9cdc841ae0170))
- **hardening:** Tolerate undefined sender in onMessage guards ([2dde61d](https://github.com/darshi1337/apogee/commit/2dde61dca665c38e6c2e0c6beff500e7665cedb6))
- **hardening:** Validate host in direct provider constructors ([caf98ea](https://github.com/darshi1337/apogee/commit/caf98ea9ce61d6dabf4622509ee44d782c8fe234))
- **hardening:** Validate port.sender in onConnect handlers ([00f199d](https://github.com/darshi1337/apogee/commit/00f199d8f831e8a66869086ee1fbeb9857d549e7))
- Include translation engine in cached output identity ([#100](https://github.com/darshi1337/apogee/issues/100)) ([71c67b3](https://github.com/darshi1337/apogee/commit/71c67b3b5c382fda4ef7d9548b3e962f9fb85fd3))
- Keep lock-timeout timer referenced so waiters are never cancelled ([d1d4635](https://github.com/darshi1337/apogee/commit/d1d46354c721d7a50914a16cd5a2a41753fe155a))
- **loopback:** Share one validator across service worker and diagnostics ([58cd217](https://github.com/darshi1337/apogee/commit/58cd217aae638e5f3cf78da8326be57aef372a63))
- Multi-tab view-state shape, subtitle caps, model allow-list, rag key ([6f7cd8c](https://github.com/darshi1337/apogee/commit/6f7cd8c1d7b92f58f8a1d160d7d612233529e7c9))
- Multi-tab view-state shape, subtitle caps, model allow-list, rag key ([1bc2052](https://github.com/darshi1337/apogee/commit/1bc2052896b0a3eb7747647046597143bfd5ceb5))
- Name http://[::1]/* verbatim in PRIVACY.md for the permissions-doc check ([2fb63b1](https://github.com/darshi1337/apogee/commit/2fb63b17c23091c06fc71f6a86442b7aa4260128))
- Orphan view-state keys, dedupe highlight matcher, harden generate-text ([ae48240](https://github.com/darshi1337/apogee/commit/ae48240fc30f9412c3ae3c7e991dee7ae5bd2fdc))
- Orphan view-state keys, dedupe highlight matcher, harden generate-text ([0a0c244](https://github.com/darshi1337/apogee/commit/0a0c244e64a7a16b61a6c6eb15202044661b5827))
- Per-engine inference locks with timeout, keep healthy engine on transient error ([bac0a21](https://github.com/darshi1337/apogee/commit/bac0a21949501cba9673f99daf88b770271b48d2))
- Per-engine inference locks with timeout, keep healthy engine on transient error ([#268](https://github.com/darshi1337/apogee/issues/268)) ([6d81524](https://github.com/darshi1337/apogee/commit/6d81524ef7df3a21edb95c3a4419504e5d2aa805))
- **permissions:** Gate extraction on denial, distinguish lookup failures ([#304](https://github.com/darshi1337/apogee/issues/304), [#306](https://github.com/darshi1337/apogee/issues/306)) ([b7bbb85](https://github.com/darshi1337/apogee/commit/b7bbb859ae8e1d4408f43b37b297a3914feba07b))
- **permissions:** Gate extraction on denial, distinguish lookup failures ([#304](https://github.com/darshi1337/apogee/issues/304), [#306](https://github.com/darshi1337/apogee/issues/306)) ([16b4459](https://github.com/darshi1337/apogee/commit/16b445905d8848e72b2f71903703b86aee71cb2e))
- Polish past-summary delete for collapsed and expanded cards ([9d64517](https://github.com/darshi1337/apogee/commit/9d6451738d70c737d6eb8aea2f722191124fb18b))
- Popup ui transfering to side-panel ([88bb32f](https://github.com/darshi1337/apogee/commit/88bb32fa96bf300aa8ca630c598e28512e1b102e))
- **popup:** Defrag-style segmented download progress ([#316](https://github.com/darshi1337/apogee/issues/316)) ([d45251a](https://github.com/darshi1337/apogee/commit/d45251ad2d8eba1a9ab8a06dfd2fd71138a377ed))
- **popup:** Empty-state wordmark and bulk JSON export ([#310](https://github.com/darshi1337/apogee/issues/310)) ([7142af0](https://github.com/darshi1337/apogee/commit/7142af07c1de5ad11e178e03b3e6753379e7fb97))
- Pretteir issues ([a91dccb](https://github.com/darshi1337/apogee/commit/a91dccbe06e3bed24e7ee0f42c9b96fef06b453f))
- Prettier issues ([715492e](https://github.com/darshi1337/apogee/commit/715492efacf405a7394556d762b1798b2ba2d599))
- Prettier issues ([64c6553](https://github.com/darshi1337/apogee/commit/64c65537e68d792edb5fe171af7c4ef3471fc822))
- **privacy:** Document Reddit same-origin .json fetch; add extractor egress parity test ([858ddba](https://github.com/darshi1337/apogee/commit/858ddbac03b21590b2431d432223eb9dc0d9b454))
- Quick audit wins (viewport, icons dup, CSP, ollama leak, abort drain, privateHosts count) ([b58f86a](https://github.com/darshi1337/apogee/commit/b58f86a73226aad99dc885c187dfb6207d6accc3))
- Quick audit wins (viewport, icons dup, CSP, ollama leak, abort drain, privateHosts count) ([7cca9d7](https://github.com/darshi1337/apogee/commit/7cca9d792dba1bb821815b1714e4ecbede426654))
- Quick wins for audit findings ([fa2b1a7](https://github.com/darshi1337/apogee/commit/fa2b1a7be5aa9cd12633ad08cdd95a134f1981b0))
- Quick wins for audit findings (fixes [#203](https://github.com/darshi1337/apogee/issues/203), fixes [#204](https://github.com/darshi1337/apogee/issues/204), fixes [#207](https://github.com/darshi1337/apogee/issues/207), fixes [#208](https://github.com/darshi1337/apogee/issues/208), fixes [#209](https://github.com/darshi1337/apogee/issues/209)) ([f73841f](https://github.com/darshi1337/apogee/commit/f73841f96a39195081b599e7b5ec9029d9d4a75f))
- Register GitLab extractor globals ([316bb14](https://github.com/darshi1337/apogee/commit/316bb14c79d99e10bd0710865c564364f91b79ab))
- **release:** Migrate from deleted chrome-webstore-upload-action to chrome-webstore-upload-cli@4 (API v2) ([2b5aeaf](https://github.com/darshi1337/apogee/commit/2b5aeaf7684d14f1b5455f9038471dd4c83470ee))
- Remove dead plaintext export, getURL fallbacks, PUA link token ([49129f4](https://github.com/darshi1337/apogee/commit/49129f45ffc2f53af2c4a20f3486c31675b44857))
- Remove dead plaintext export, getURL fallbacks, PUA link token ([9da732e](https://github.com/darshi1337/apogee/commit/9da732e128b00addfd1b5f73a5f2d93ee0a99f70))
- Remove stray trailing true; statement in content.js ([41d8438](https://github.com/darshi1337/apogee/commit/41d84384d89a61b535d047fa0f1ead0ea9a81a96))
- Remove stray trailing true; statement in content.js ([551b153](https://github.com/darshi1337/apogee/commit/551b153a42abb3de13a3e59e9573384d2b79ceb0))
- Remove unused gmail brand icon ([84b6b1c](https://github.com/darshi1337/apogee/commit/84b6b1cf22b3f1add33f7a9abece6072ae9cd39d))
- **resilience:** OOM recovery and cancellation handling on large documents ([#114](https://github.com/darshi1337/apogee/issues/114)) ([6ad4324](https://github.com/darshi1337/apogee/commit/6ad4324924156512ce45683ba15bde6200f22154))
- Remove footer wordmark overlay from popup ([36fc9ed](https://github.com/darshi1337/apogee/commit/36fc9edaf0022a5902bccaea097295be32885197))
- Remove footer wordmark overlay from popup ([aa21044](https://github.com/darshi1337/apogee/commit/aa21044074af476a89344a08fde667b63b58cd14))
- Restore completed summaries after stream expiry ([49b3b2b](https://github.com/darshi1337/apogee/commit/49b3b2bac7bb8601cb1d76cdc80fb2e143011d05))
- Restore Ollama connectivity for loopback variants without opening SSRF ([0fc5c1b](https://github.com/darshi1337/apogee/commit/0fc5c1bd87fbdec0153f8cdda6297e2fa0d57053))
- Restore Ollama connectivity for loopback variants without opening SSRF ([7727ae4](https://github.com/darshi1337/apogee/commit/7727ae434ae90af558ee377327f196a8e64d4e83))
- Reuse cached content when re-rendering a summary in a different format ([#177](https://github.com/darshi1337/apogee/issues/177)) ([1cef996](https://github.com/darshi1337/apogee/commit/1cef9964b376c273dbb33abbe17ec486e5ba9170))
- Reuse cached content when re-rendering a summary in a different format ([#177](https://github.com/darshi1337/apogee/issues/177)) ([e85c92c](https://github.com/darshi1337/apogee/commit/e85c92cb967c5c1f2da7df02a3aad07cb8a5f057))
- Review nits on GitLab extractor ([47c9808](https://github.com/darshi1337/apogee/commit/47c98080651c357e25532cac2b49f5e2ff471e24))
- **security:** Cap pasted-text and plain-text file inputs ([61dffec](https://github.com/darshi1337/apogee/commit/61dffeccd72ac44e72bc32e2aa3a0322e35d2de5))
- **security:** Close diagnostics redaction gaps ([436fb9f](https://github.com/darshi1337/apogee/commit/436fb9f50b49f67b52867b88e9d1d6c968e9b763))
- **security:** Fail closed when chrome.permissions API is absent ([ca56f0c](https://github.com/darshi1337/apogee/commit/ca56f0c2e9d938cf31ba8828f0ebede86da25fc5))
- **security:** Fence question, custom instructions, and translate text in prompts ([5e83d6d](https://github.com/darshi1337/apogee/commit/5e83d6d76bf27c341cd078aac6c20156f02acb77))
- **security:** Preserve credential syntax while redacting ([22e96c4](https://github.com/darshi1337/apogee/commit/22e96c4a72055cf52e9fab04c55d104f4610a653))
- **security:** Preserve existing API key diagnostics redaction ([33765d9](https://github.com/darshi1337/apogee/commit/33765d9a01144641500a1c825d8a526fc9dcad0c))
- **security:** Redact diagnostic extra values ([5c5a140](https://github.com/darshi1337/apogee/commit/5c5a140010a9f0d1929282a483164b1aa8c7e04b))
- **security:** Redact JSON api keys in logs ([bedf40d](https://github.com/darshi1337/apogee/commit/bedf40daca017e34bac6521499f1b0a11326c554))
- **security:** Redact sensitive diagnostic extras ([1017292](https://github.com/darshi1337/apogee/commit/1017292c03a043022ddf12ea019c95b33781a740))
- **security:** Render stored summaries without clickable links ([97b799a](https://github.com/darshi1337/apogee/commit/97b799a106363f16111b9257c5eea14c2b3471e3))
- **security:** Resolve CodeQL alerts for URL schemes, hostname regex, and markdown sanitization ([26485bb](https://github.com/darshi1337/apogee/commit/26485bbb649d3d4f3bf0bb24d99d7e56d0c95f65))
- **security:** Sanitize page-controlled YouTube chapter titles in brief prompt ([fbd4f68](https://github.com/darshi1337/apogee/commit/fbd4f683c6b364f11ce65a84f6be3d427eef1fe6))
- **security:** Strict sender + tab reject in highlight listener ([3da75b1](https://github.com/darshi1337/apogee/commit/3da75b16a777e5ba1ab1894965e790c92773a11b))
- **security:** Tighten credential-key matching, cover password, drop lock churn ([4f73b79](https://github.com/darshi1337/apogee/commit/4f73b796bd11ebc228c23b935adff8e6f272ddf7))
- Sender/tab gates on highlight, popup, content listeners ([f98d047](https://github.com/darshi1337/apogee/commit/f98d0475bb078b95dbbde93de2ca995babbfd9c3))
- **service-worker:** Remove duplicate startLocalHttpStream call for LOCAL provider ([#151](https://github.com/darshi1337/apogee/issues/151)) ([bc31fc9](https://github.com/darshi1337/apogee/commit/bc31fc92b9ff1219cc750b61e82a32a5fd3fabce))
- **service-worker:** Route multi-tab summarize through the correct provider ([#152](https://github.com/darshi1337/apogee/issues/152)) ([ea8ddfc](https://github.com/darshi1337/apogee/commit/ea8ddfc227bddb6ef6be68ac3bdab5b923bacb62))
- **settings:** Validate llama host in UI with shared loopback validator ([abb1b7e](https://github.com/darshi1337/apogee/commit/abb1b7ef9f6f14dd3ef10fb8112cae6d002f59e7))
- Show upload only in side panel ([51de3d7](https://github.com/darshi1337/apogee/commit/51de3d712626c4bff080a93b8faded21286f731d))
- Show upload only in side panel ([939d315](https://github.com/darshi1337/apogee/commit/939d3155bb49ceb5bcd0f9a0bbfd290b9aea5db9))
- **side-panel:** Sync panel on tab switch, retry extraction with one-site grant, inline extractor chip ([33f0e62](https://github.com/darshi1337/apogee/commit/33f0e626e052ce8e6dbc23382ab166317f5b9975))
- **sidepanel:** Use port connection lifecycle to reliably detect active side panel state ([c8ba4b5](https://github.com/darshi1337/apogee/commit/c8ba4b57ab70c33b202fb8c7045c7d9960858f01))
- Stop triple-buffering 50MB file uploads, cap expanded text ([db4fda5](https://github.com/darshi1337/apogee/commit/db4fda5501d2a36529b54ae59133713c0c30b036))
- Stop triple-buffering 50MB file uploads, cap expanded text ([6611734](https://github.com/darshi1337/apogee/commit/66117343e962c0c232d48607b27fb17d25f4b67e))
- **summarize:** Handle post-OOM oversized final reduce and clarify fanIn ([a268445](https://github.com/darshi1337/apogee/commit/a26844513b7a2e203183d7bc9b4e2d1f95e2305e))
- Testable http(s) allowlist helper for summary link navigation ([a9dfefd](https://github.com/darshi1337/apogee/commit/a9dfefd66d4b1f99f8e52b2753c073baceb2508f))
- **test:** Assert permissions in manifest.test.js to fix unused variable warning ([13cd817](https://github.com/darshi1337/apogee/commit/13cd8179b40e09d300c4ed9d0b9ba052e9584cb3))
- **test:** Clean up unused variables in extensionApiMock helper ([b0af026](https://github.com/darshi1337/apogee/commit/b0af026b884c0459b93151a23a7785895991ed89))
- Translation engine cache ([#101](https://github.com/darshi1337/apogee/issues/101)) ([3303993](https://github.com/darshi1337/apogee/commit/330399328fea3f30e124507dac5c74cacc270ce1))
- Use exact-hostname egress assertions to satisfy CodeQL ([772b512](https://github.com/darshi1337/apogee/commit/772b512ef16f513774e2655e90a76e1ee36ae0f7))
- Validate summary link protocols ([d745937](https://github.com/darshi1337/apogee/commit/d745937b576699f5bf3ba58a60adb0af450e1610))
- Validate summary link protocols ([6c70c08](https://github.com/darshi1337/apogee/commit/6c70c08df47821940c9dc21b0bcca7017b1d53da)), closes [#266](https://github.com/darshi1337/apogee/issues/266)
- Validated-input LOWs (providers, finalize text, model name, settings schema) ([e6b8ea5](https://github.com/darshi1337/apogee/commit/e6b8ea5f9f9c420bf7a065854224057ef456793d))

### Security

- **content:** Remove exposed global window.__apogeeHighlight (fixes [#121](https://github.com/darshi1337/apogee/issues/121)) ([03106dc](https://github.com/darshi1337/apogee/commit/03106dce4029762b87b31eef17b280c33f4bb619))
- **content:** Remove exposed global window.extractPageContent (fixes [#122](https://github.com/darshi1337/apogee/issues/122)) ([3339d28](https://github.com/darshi1337/apogee/commit/3339d28f5eee6d7d880bc672d1efb956981fd655))
- **deps:** Resolve image-size DoS vulnerabilities in web-ext (fixes [#120](https://github.com/darshi1337/apogee/issues/120)) ([2232fd2](https://github.com/darshi1337/apogee/commit/2232fd2e05a30dd09217266da72fc14e7657cbcf))
- **extractors:** Cross-validate script tag data against page URL (fixes [#124](https://github.com/darshi1337/apogee/issues/124)) ([f93a6a4](https://github.com/darshi1337/apogee/commit/f93a6a47ea9f6b94c1d76363e49aafa861b811f6))
- **gmail:** Sanitize sender email field against prompt injection (fixes [#123](https://github.com/darshi1337/apogee/issues/123)) ([d397656](https://github.com/darshi1337/apogee/commit/d3976561d554a7a2d2c8246f7b0947cb41834b94))
- Harden log sanitization, session cookies, host validation, and notification targets (fixes [#129](https://github.com/darshi1337/apogee/issues/129), fixes [#130](https://github.com/darshi1337/apogee/issues/130), fixes [#131](https://github.com/darshi1337/apogee/issues/131), fixes [#132](https://github.com/darshi1337/apogee/issues/132)) ([82f970e](https://github.com/darshi1337/apogee/commit/82f970e56d6b6883617f6596470689341667cac4))
- **service-worker:** Add size limit on extract-pdf base64 input (fixes [#126](https://github.com/darshi1337/apogee/issues/126)) ([1ae01f9](https://github.com/darshi1337/apogee/commit/1ae01f9c40076569b70ae2fb8518c35ea6f28565))
- **service-worker:** Enforce internal tab selection for summarize-multi-tab (fixes [#125](https://github.com/darshi1337/apogee/issues/125)) ([31ffe4a](https://github.com/darshi1337/apogee/commit/31ffe4a93e7ac1ffd09b4ab5d62fd38bd3b68134))
- **service-worker:** Sanitize finalize object in stream-finished handler (fixes [#119](https://github.com/darshi1337/apogee/issues/119)) ([5595de8](https://github.com/darshi1337/apogee/commit/5595de879940909d77d83c16b5acb3c69b13d231))
- **service-worker:** Validate message payload and finalize server-side (fixes [#118](https://github.com/darshi1337/apogee/issues/118)) ([85cada9](https://github.com/darshi1337/apogee/commit/85cada90a39e2e7b62cdc664d89484e113ff9f01))
- **service-worker:** Validate sender.tab context in message router (fixes [#127](https://github.com/darshi1337/apogee/issues/127)) ([578d8b9](https://github.com/darshi1337/apogee/commit/578d8b95ac8d981a12a9828a50da8bb00c206894))
- **storage:** Encrypt or exclude plaintext page titles in cacheOrder (fixes [#128](https://github.com/darshi1337/apogee/issues/128)) ([6546a4d](https://github.com/darshi1337/apogee/commit/6546a4da10a1f52d221ddadcb39fd2324788de47))

## [0.2.1] - 2026-08-19

### Added

- **Filter past summaries by title.** A search input above the past summaries list in the popup allows filtering stored summaries in real time by title or content preview. (#25)
- **Lobste.rs site extractor.** Custom extractor for Lobste.rs comment threads that strips navigation/vote metadata, parses comment trees into readable Markdown, and adds thread truncation options. (#22)
- **Detected extractor chip.** Display detected extractor chip (e.g. Lobste.rs, Wikipedia) in the popup header. (#28)
- **Optional YAML frontmatter on Markdown export.** Allow exporting summaries with YAML frontmatter containing metadata like title, URL, and date. (#29)
- **Hindi, Vietnamese, and Thai output languages.** Added output summary translation support for Hindi, Vietnamese, and Thai. (#27)
- **A Wikipedia extractor.** Wikipedia articles were going through the generic Readability path, which kept the whole citation apparatus. On the World War II article that was 169,014 characters in 30 chunks, of which 76,568 (45%) were See also, Notes, References, Further reading and External links. The extractor cuts from the first appendix heading, drops navboxes, infoboxes and the 506 inline citation markers, and re-emits the real section headings as Markdown so the heading-aware chunker can use them: the same article is now 85,659 characters in 17 chunks, and the section detector recognises 33 sections where it previously found 3. Article namespace only; anything else falls through to Readability. No network call.
- **Copy diagnostics as Markdown.** With engine logs recording, Settings now offers a button that copies your settings and the captured logs as a Markdown report ready to paste into an issue, so a bug report says which configuration produced it. Custom instructions and non-loopback Ollama hosts are reported as a shape (`set (42 chars)`, `custom host, port 11434`) rather than their contents. Previously the log panel was only reachable from the model progress bar, so it disappeared once a model was cached.

### Fixed

- **Remember last selected model per provider.** Switching between AI providers (In-Browser GPU, In-Browser CPU, Local Ollama) in Settings preserves and restores the previously selected model for each provider instead of resetting. (#26)
- **Raw engine and browser error strings no longer reach users verbatim.** Errors thrown by pdf.js, WebLLM, Transformers.js, Ollama, or the browser itself were rendered as-is in the popup and in desktop notifications. A new `UserFacingError` class marks messages written for users; everything else is mapped by `toUserMessage()` onto one of six generic fallbacks (PDF, in-browser model, Ollama, stream/disconnect, page-reading, and a catch-all), while the original error is preserved in `console.error` and the diagnostics buffer for bug reports. (#18)

### Changed

- **The popup follows the site's visual language.** Gradients and decorative shadows are gone (the landing page uses neither), the active segmented control is the purple accent rather than ink, the summary card separates by tint instead of shadow, and secondary labels are set in the mono eyebrow style the site uses.
- **Typography corrections in the popup.** The `@font-face` blocks declared a `100 800` weight range for variable fonts whose axis is `200 700`, so the browser was synthesising weights instead of using the real masters. Font families now come from tokens with proper fallback stacks (47 declarations had no fallback at all), and the size scale is eight integer steps instead of thirteen including six half-pixel values.
- **Removed dotted heading patterns.** Removed dotted pattern under headings except the last.

### Removed

- **Four unused bundled fonts.** `Metropolis-{Regular,Medium,Bold}.otf` and `MozillaText-Bold.ttf` were referenced by nothing but were copied into every build, adding roughly 137 KB to the packaged extension.

### Security

- **Prompt fencing and injection protection.** Content fencing and explicit grounding rules added across all prompt builders in `prompts.js` to mitigate prompt injection risks. (#10)
- **Bumped `pdfjs-dist` from 6.1.200 to 6.2.108**, clearing GHSA-hq66-cqwq-w95j (arbitrary JavaScript execution upon opening a malicious PDF). The two existing mitigations (`isEvalSupported: false` and the extension CSP's lack of `unsafe-eval`) already blocked the exploit path, but a known-vulnerable dependency is flagged by `npm audit` and by store reviewers. `npm audit --omit=dev` now reports zero vulnerabilities. (#15)

## [0.2.0] - 2026-08-06

### Fixed

- **The documented permissions now match the manifest.** The privacy policy claimed no host access beyond loopback while the extension also holds `*.bilibili.com` / `*.hdslb.com` for subtitle fetches; the README and the store listing justified a `clipboardWrite` permission that is not requested (the copy buttons use the async Clipboard API, which needs none) and omitted `declarativeNetRequestWithHostAccess`, which is. All four documents now describe the same permission set.
- **Get in touch** is down to the three actions plus a footer: the About Apogee blurb is gone (the same copy already lives in the README and the store listing), and the version line it sat above stays.
- **PDF summarization/Q&A now works on Chrome/Edge.** The PDF's bytes were passed between extension contexts as a raw `ArrayBuffer`, which Chromium's JSON-based message serialization silently turns into an empty object, so every PDF failed as "might be a scanned image" on Chrome/Edge (Firefox structured-clones messages and was unaffected). The bytes now travel base64-encoded. Real PDF failures (password-protected, invalid file) also surface their specific error message now instead of being flattened into the generic scanned-image text.
- **Background summarize (right-click/shortcut) on non-saved pages is no longer lost.** With "Don't save" enabled, or on a sensitive host (Gmail etc.), the per-tab resume pointer was refused entirely, so the completion notification's "click to view" led to an empty Home view. The pointer (stream id + URL hash, no page content) is now stored so the popup can reattach; summaries/Q&A content itself is still never written to disk for those pages.
- Concurrent writes to the summary/content/view-state FIFO indexes are now serialized per context, so two jobs finishing at once can't drop an index entry and leave an orphaned cache key behind.
- The popup no longer falls back to Home with a console error when opened without a granted tab URL (e.g. via a completion notification).
- The "Unknown or expired stream" internal error string was replaced with a user-readable explanation.
- **Summary and answer links now open in the current tab.** Clickable links in a summary or answer (e.g. YouTube jump-to-timestamp links) opened a new tab every time; they now navigate the tab being summarized in place.
- **Clicking a link in an expanded Past Summary no longer collapses the card.** A link inside an expanded entry (again, YouTube timestamps) bubbled up to the card's expand/collapse toggle, so following one also snapped the summary shut.
- **Long unbroken strings no longer get clipped.** A long URL, hash, or code span in a summary or answer ran past the popup edge (clipped by the popup's `overflow-x: hidden`) instead of wrapping; these now break to the next line.
- **An empty answer now explains itself.** A question that streamed back nothing left a blank bordered box, indistinguishable from a glitch; it now shows a short "No answer came back, try rephrasing" message.
- Past Summaries linkify their content deterministically instead of depending on whichever tab happens to be active (a stored summary carries no origin of its own, so only always-trusted YouTube timestamp links stay clickable).
- **A jump-link inside a Past Summary no longer hijacks the current tab.** Past summaries are for other pages, not the tab you're on, so their timestamp links now open a new tab instead of navigating whatever page you currently have open (only current-page summary/answer links seek the active tab).
- **Video summary cards show real content in their preview again.** A video summary opens with a "## Summary" (or "## Overview") heading, which the Past Summaries list rendered as the literal word "Summary" for every video; the preview now skips a leading heading and shows the first line of actual content.
- **The "time saved" badge no longer shows a wrong value on a restored summary.** When a tab carried a stale view state from a previously-visited URL, the badge could size itself against the wrong original (e.g. a past video's runtime applied to an article's cached summary); it is now shown only when the saved inputs belong to the page being displayed.
- Settings radio buttons keep their circular shape when a long label wraps, and the summary footer no longer leaves an empty gap when it has nothing to show (e.g. after a summarize error).
- **Long-running jobs are no longer killed mid-generation on Chrome.** Manifest V3 terminates the background service worker after ~30s without an extension event, and a job buffered there (Local Ollama always, Transformers.js on Firefox) can easily stay silent longer than that: a multi-chunk summarize emits nothing while it maps each chunk, and a cold Ollama model can take that long to return its first token. The worker was dying mid-fetch and the popup reported "Connection to the model was lost before the response finished". A 20s heartbeat now holds the worker up for exactly as long as a job (including the suggested-questions pass that follows it) is actually running.
- **Local Ollama summaries of long pages now report progress** instead of sitting on a frozen spinner until the final pass starts streaming. The map/reduce/translate stages report "Summarizing part N of M", "Merging summary", and "Translating", the same treatment the in-browser engines already had.

### Changed

- **No more remotely loaded code: WebLLM's per-model WASM kernels are now bundled into the Chrome package** (downloaded and SHA-256-verified at build time, see `apogee-extension/scripts/model-libs.mjs`) instead of being fetched from `raw.githubusercontent.com` at runtime, and that host was removed from the extension CSP. This closes a supply-chain hole and a Chrome Web Store "no remotely hosted code" policy risk; only model weights (data) are fetched at runtime. `@mlc-ai/web-llm` is now pinned exactly so the bundled kernels can't drift from the engine version.
- **SponsorBlock sponsor stripping now always runs.** The k-anonymity lookup is best-effort: when a video has no crowd data, the request fails, or you have turned the lookup off under Settings, Privacy, the local, network-free phrase heuristic runs instead, so sponsor reads are stripped either way.
- The two in-browser AI provider options are now labeled **In-Browser AI (GPU)** (WebGPU) and **In-Browser AI (CPU)** (Transformers.js), instead of two identical "In-Browser AI" rows told apart only by a small badge.
- A distinct amber "Checking…" status dot shows during the initial connection probe (which can take a few seconds on a cold WebGPU start) instead of the gray "disconnected" dot.
- The header logo no longer shows a clickable cursor on Home, where its "back to Home" click is a no-op; it still works as that shortcut from Summary and the other views.
- **Redesigned popup: an original duotone icon set and a flat, ruled layout.** The 26 shipped SVG assets are replaced by icons drawn for Apogee and inlined in `popup/icons.js`: every glyph is a soft accent fill under a `currentColor` stroke, so an icon takes the colour of the text beside it instead of being recoloured through a CSS filter. `icons.js` loads as its own module script, so glyphs still render if `popup.js` fails to boot, and icon buttons carry an `aria-label` now that there is no `<img alt>`. The surrounding chrome matches: rounded cards and drop shadows give way to boxes stacked flush on a shared hairline. The same set is shared with the landing page (`docs/app.js`).
- **Response format moved out of Settings** onto the home view, as a segmented bullets/sentences/paragraphs control directly under "Summarize this page", so the choice sits where it is used.
- **Internal code layout:** `lib/` (30 flat modules) and its `tests/` were reorganized into domain subfolders, `engines/`, `summarize/`, `language/`, `extract/`, `retrieval/`, `storage/`, and `util/`, with `constants.js` kept at the root. A pure move plus import-path rewrite; no behavior change.
- **Video summaries are now a length-scaled brief.** A YouTube or Bilibili summary is a short written gist plus a "Key moments" timeline of jump-to-timestamp links, sized to the video's length (a short clip gets a few moments, a long talk gets a denser timeline). When the video's description defines real chapters, the summary follows those chapters instead, with a section per chapter. Every timestamp stays a clickable link back to that moment in the video.
- **The "~X min saved" badge now persists across popup reopen.** The inputs it needs (a video's runtime, or the original page's word count) are saved alongside the summary, so the badge is recomputed and shown again when a cached summary is restored, instead of vanishing the first time the popup was closed and reopened.

### Added

- **A landing page** at <https://darshi1337.github.io/apogee/>, served from `docs/` and published by a GitHub Pages workflow on every push to main that touches it. Static, no build step, and it shares the extension's icon set.
- **Bilibili video support.** Bilibili videos are now summarized the same way YouTube videos are: the extractor pulls the video's timestamped subtitle track (fetched through the service worker, using your existing Bilibili login, since Bilibili only exposes subtitles to a signed-in session) and the summary carries jump-to-moment links back into the video (`?t=<seconds>`). Multi-part videos honor the `?p=N` selector, and a video with no subtitles falls back to a description-only summary. See the privacy policy for the one new network request this adds.
- **Custom instructions.** A free-text box under Settings lets you add standing instructions (e.g. "Explain like I'm five", "Focus on the technical details", "Answer in a formal tone") that are appended to every summary and Ask answer on top of Apogee's built-in prompt. They are layered under the grounding rules, so a page cannot smuggle instructions through this channel, and capped at 2000 characters. Leave it blank to use the defaults unchanged.
- **Translations: summaries, Q&A answers, and suggested questions can now be produced in a chosen output language** (Settings, then Summary language; 29 languages, English by default, "Same as article" to keep the source language). Two engines are selectable under Settings, then Translation engine: the default **LLM** engine (the summarization model writes directly in the target language, verified, with a translate-pass fallback, no extra download), and an opt-in **Opus-MT** engine (dedicated Helsinki-NLP translation models, ~80&nbsp;MB each, downloaded from Hugging Face and cached offline) that generates neutrally then translates deterministically while preserving bullet/timestamp structure. Opus-MT is stronger on low-resource languages; it uses dedicated `opus-mt-en-<code>` models where available, the grouped `opus-mt-en-mul` model otherwise, and falls back to the LLM engine for the handful of languages it can't reach (Slovak, Korean, Traditional Chinese). See the README "Translations" section for the full per-language model table.
- Keyboard accessibility: Settings radio buttons have a visible focus ring again, summary bullets can be focused and activated (Enter/Space) for highlight-in-page, and all decorative motion is disabled under `prefers-reduced-motion`.
- **Screen reader support across the popup.** The connection status pills and the model-download banner are live regions, the progress bar reports its value through `role="progressbar"` (the percentage text is hidden from assistive tech so it can't re-announce on every tick), and a clipped live region speaks the events that have no visible text of their own: summary ready, answer ready, copied. Summary failures announce as alerts. The logs panel, the prompts toggle and each past-summary card now expose `aria-expanded`, and switching views moves focus to the view being opened instead of leaving it stranded on the hidden one.
- The **Get in touch** footer credits contributors, linking to the repository's contributor graph.
- Bundled font licenses are now documented and shipped (`apogee-extension/assets/fonts/LICENSE.md`).

### Security

- **Cache keys are derived with SHA-256 instead of a 53-bit non-cryptographic hash.** Summary, prompt and page-content keys, plus the per-tab view-state pointer, are keyed by a truncated SHA-256 of the page URL. The previous cyrb53 digest was short enough to brute-force against a candidate URL list, so anyone with local access to extension storage could confirm which pages had been summarized; that no longer holds. Keys written by earlier versions simply miss and age out of the FIFO, which costs one re-summarize per cached page. cyrb53 remains where it is not a privacy boundary (the in-memory embedding index).
- Engine progress logging is now opt-in rather than always writing model-loading diagnostics to the console. Errors are still logged unconditionally. It is switchable in two places that stay in sync: **Settings, then Diagnostics**, which can be armed before starting a job (what a bug report needs), and the existing **Show logs** panel, which only exists while the model-progress banner is on screen.

## [0.1.9] - 2026-07-25

### Changed

- **Bullet summaries of long documents are now deduplicated and coherent.** Bullets mode previously streamed each chunk's bullets straight through with no merge step, so a long multi-chunk document (e.g. a big PDF) could repeat the same point across chunk boundaries. It now runs the same map + reduce shape as the other modes: every chunk is summarized, then a single synthesis pass merges them into one deduplicated list. To avoid the old regression where a fixed 8-14-bullet reduce crushed a whole document down to almost nothing, the reduce pass scales its target bullet count with the number of chunks merged (grows per chunk beyond the first, capped so a very long document stays skimmable). WebLLM and Ollama share this logic, so both backends produce identical output for the same page.

### Added

- **Transformers.js (in-browser CPU AI) is now available on Chrome/Edge**, not just Firefox, as an opt-in alternative to WebLLM in Settings, useful on machines without WebGPU.
- **Resummarize button** on the finished summary card, re-runs the summarize flow (re-extracting the live page, not a stale cache) without going back to Home first. Shares the same cancel-in-flight/re-run path as the Home "Summarize this page" button.
- **"~X min saved" badge** on the finished summary card, estimated locally from original vs. summary word count against an average reading speed, no server round-trip. Hidden when the gap is negligible (near-empty page, or a summary that isn't meaningfully shorter) or when the summary came straight from cache on popup reopen, since the original page text isn't held onto in that case. For YouTube videos the badge instead compares the video's actual runtime against the time to read the summary, since a transcript's word count doesn't track spoken-word runtime the way normal reading speed tracks normal reading.
- **Timestamped YouTube summaries.** The transcript extractor now threads inline `[MM:SS]` markers through the text (from SponsorBlock/heuristic- cleaned captions), and the summarizer cites them as clickable links back to that moment in the video (`&t=SECONDSs`), inspired by [tantara/openbrief](https://github.com/tantara/openbrief)'s YouTube summarizer. Every point still follows your chosen response format (bullets, sentences, or paragraphs); each one just leads with its timestamp link now. Long videos are condensed in a map pass (one model call per transcript chunk) before a single assembly pass turns the notes into the final summary, the same chunking budget per-model summaries already use.

### Fixed

- **YouTube timestamp links on Shorts.** Timestamp deep-links assumed a `watch?v=` URL with an existing query string, so a bare `/shorts/<id>` URL produced a broken `/shorts/abc&t=42s`. Links now normalize to a canonical `watch?v=<id>&t=` URL when the video id is recognizable (Shorts, `youtu.be`, or `watch`), and otherwise pick the right `?t=`/`&t=` separator for whatever URL they were given.
- **Cancelling one summary no longer interrupts another.** Cancelling a WebLLM stream called `interruptGenerate()` unconditionally, so cancelling a queued or already-finished job during a rapid resummarize could stop the different job that actually held the engine. The offscreen document now tracks which stream owns the engine and only interrupts when the cancelled stream is the one generating.
- **Malformed Ollama responses report the real cause.** A bad line in Ollama's streaming NDJSON used to surface as "Could not connect to Ollama…", sending users to chase a networking problem that wasn't there; it now reports a malformed-response error instead.
- **Background summarize on an empty page is no longer silent.** A context-menu or keyboard-shortcut summarize that bailed early (unreadable page, no thread open in Gmail, image-only PDF) returned with no feedback; it now posts a "Nothing to summarize" notification explaining why.
- **Transformers.js no longer freezes on long articles.** Input past the model's context budget used to grow chunks without bound instead of capping them, so a long page could stall for tens of minutes with no visible progress, indistinguishable from a hang. Long input is now truncated to a bounded number of context-sized chunks instead (with a "Long page, summarizing the beginning" notice), generation length is capped, and the progress line updates continuously with a running word count instead of sitting on one static message for the whole wait.
- Summary error messages use a theme-aware color instead of a hardcoded red.

### Security

- **Links in model output are restricted to the summarized page's own origin** (plus `youtube.com`, the only host Apogee itself asks the model to link to, for jump-to-video timestamps). Because model output is steered by page content, a malicious page could otherwise get a phishing link, dressed as a timestamp, rendered as a real clickable link in the popup; such links now render as plain text.
- **Per-tab view state is cleared when a tab closes** rather than lingering until FIFO eviction, and **completion notifications omit the page title on sensitive hosts** (email, messaging), where a title can carry a subject line or address that OS notification centers may log persistently.
- **The Transformers.js WASM runtime is now bundled with the extension** instead of being fetched from jsDelivr at runtime, closing the last unverified-remote-code path in the in-browser inference stack. Chrome's CSP no longer needs a CDN allowance at all.

## [0.1.8] - 2026-07-21

### Added

- **Cancel button for Summarize and Ask.** Cancelling now actually interrupts generation server-side instead of just hiding the UI while the job kept running in the background: `engine.interruptGenerate()` for WebLLM, an `AbortController`-driven `fetch` abort for Local Ollama, and a checked signal between chunks for Transformers.js. Cancelling a summary returns to Home; cancelling a question returns to the empty question box rather than discarding the page context.
- **Copy-to-clipboard** buttons on the generated summary, the Ask answer, and each entry in the new Past Summaries list below.
- **Past Summaries list on Home**, populated from the same local cache that already backed instant reopens. Shows the first line of each summary as a one-line preview (markdown markers stripped), click to expand in place. Capped at the 8 most recent; hidden entirely with nothing cached yet (fresh install) or after clearing data.
- The logo/brand mark in the header is now clickable and returns to Home from the Summary view.
- Rotating playful loading text while summarizing (`TL;DRing`, `Distilling`, `Orbiting`, `Reaching apogee`, and 30+ more), picked at random each time instead of always showing the same "Summarizing" label.
- A one-line credit to Mozilla's discontinued Orbit as this project's inspiration, on the "Get in touch" page.
- **Page titles in the Past Summaries list.** Entries previously showed only a one-line text preview, URLs are deliberately never stored (even cache keys only carry a hash), so there was no way to tell entries apart at a glance; each card now also shows the page's title above the preview. Entries persisted before this existed just show the preview alone.
- **Right-click "Summarize this page"** context-menu entry and a keyboard shortcut (default `Alt+Shift+U`, remappable any time via `chrome://extensions/shortcuts`) that summarize the active tab without opening the popup at all. A hint badge on the "Summarize this page" button shows whatever the shortcut is actually currently bound to (read live via `chrome.commands.getAll()`, so it can't go stale if you remap or clear it, unlike a hardcoded label). A system notification fires when a shortcut/context-menu-triggered summary finishes (or fails); clicking it focuses the tab and opens the popup. Opening the popup while a background-triggered summary is still generating now shows the normal loading view (spinner, rotating verb) and live-streams the result, the same as a popup-triggered summary, instead of the default Home page with no indication anything is happening.
- **"Copy as Markdown"** button next to the existing plain-text copy button on the summary card, formats a proper note (title, source URL, summary body) for pasting into notes apps, distinct from the plain-text copy.
- **Highlight-in-page.** Click a summary bullet (or sentence/paragraph line, depending on your chosen format) to scroll to and highlight the passage of the original page it's most likely grounded in, so you can visually check the model isn't inventing things. Uses the same on-device embedding retrieval Ask already relies on to find the best-matching original-content chunk, then locates and highlights it in the live page via the CSS Custom Highlight API (no DOM mutation, so it doesn't fight React/Vue-managed pages that revert unexpected changes). Chromium-only for now, the same constraint Ask's own retrieval already has (needs the offscreen document); the affordance simply isn't shown on the Firefox build.

### Changed

- Replaced the entire icon set. The originals were raster images (17-36 KB each) wrapped in an SVG `<pattern>` purely so a CSS filter hack could tint them, which is why they looked soft and needed the imprecise filter in the first place. Now real vector icons from [Lucide](https://lucide.dev) (ISC) and the GitHub mark from [Simple Icons](https://simpleicons.org) (CC0), 320-820 bytes each. Also fixed five places that were reusing one icon for two or three unrelated settings (Status/Privacy, the two in-browser model cards, Backend), each now has its own.
- Light theme's icon color only had 2.56:1 contrast against white (measured, not eyeballed), under the 3:1 WCAG minimum for graphical UI elements, which is why it read as washed-out; retuned to 5.52:1 while leaving dark theme (already 8.2:1) untouched.
- The Settings back button now returns to whichever page it was opened from (Home or Summary) instead of always landing on Home, which previously discarded a just-generated summary still sitting in the DOM.
- "Ask Apogee a question" no longer shows an empty "Suggested Prompts" heading before a question has been asked.
- Every page's header now has rounded top corners. (Rounding all four corners was also tried, via `overflow: hidden` on the outer container, but that broke the sticky header, confirmed by a real scroll test showing it no longer stayed pinned, so it's top corners only for now.)
- Various spacing fixes: redundant stacked bottom padding on the Settings and Get in touch pages (56px down to a normal 36px), the gap below "Summarize the page" before the loading indicator, the `model-progress` card sitting flush against the header (missing top margin), and the gaps directly above/below the new Past Summaries list.
- Settings' "Backend" card is now labeled "Ollama", and its URL field's placeholder shows Ollama's actual default port (`:11434`, was showing `:8000`, left over from the old backend-server era). The field also now auto-prefixes `http://` onto a bare `host:port` value (e.g. `127.0.0.1:11434`), and surfaces the specific reason a host was rejected (wrong scheme, non-loopback host) instead of the same generic "connect to Ollama to see yours" shown when Ollama simply isn't running yet.
- The debug-logs toggle is now a real `<button>` instead of a `<span>` with a click handler, restoring keyboard focus/activation. The debug-logs panel itself moved off hardcoded dark-only inline styles onto the same themed CSS variables as the rest of the popup (it was nearly invisible in light theme).
- `prefers-reduced-motion` now also covers the connected-status pulse and the hover translate/scale transforms throughout the popup, not just the loading spinner and dots.
- The popup's initial view (a resumed stream, a cached summary, Settings, etc.) no longer waits on the WebGPU/Ollama connectivity probe before rendering. That probe can take several seconds on a cold start (creating the offscreen document) and has no bearing on which view should be shown.
- Dependency hygiene: `web-ext` now lives in `apogee-extension/package.json` (where it's actually used) instead of the repo root; `npm audit` is clean (0 vulnerabilities, was 3 high via `adm-zip`/`onnxruntime-node`, both Node-only dev tooling that never ships in the extension itself).
- Summaries are now persisted (and suggested questions generated) by the background job itself as soon as it finishes, not by whichever popup happens to still be open long enough to consume the stream. This is what makes the context-menu/keyboard-shortcut entry points above possible at all (there's no popup to rely on), and as a side effect fixes a pre-existing gap where an ordinary popup-triggered summary could be silently lost if the popup was closed before the 2-minute stream-buffer window expired.
- `manifest.json` gained `contextMenus` and `notifications` permissions and a `commands` entry, needed for the two new entry points above. No new host permissions or outbound network calls came with any of this.

### Removed

- Dead code left over from earlier refactors: the unused provider-level `suggestQuestions()` methods and their corresponding service-worker/ offscreen message handlers (`load-model`, `unload-model`, and three `*-suggest-questions` variants with no remaining caller). The actually-used suggested-questions path, the backgrounded job that persists results to storage, is unaffected.
- The unused `ClashDisplay` font: declared via `@font-face` but never applied anywhere, shipped in every install for nothing.

### Fixed

- `manifest.json` was missing the `clipboardWrite` permission. Without it, `navigator.clipboard.writeText()` from a popup can trigger an interactive permission prompt, which, combined with the popup's auto-close-on-blur behavior, could silently close the popup mid-copy, i.e. the copy button appearing to "disappear" and never actually copying anything.
- The dev-only `popup/mock.js` shim was missing `chrome.storage.onChanged`, which `popup.js` calls unconditionally at load, silently breaking the entire "open popup.html directly for UI iteration" workflow described in its own code comment (no click handlers ever attached).
- Asking a follow-up question about a PDF, after summarizing it, used to silently discard the already-extracted PDF text and re-run extraction from scratch, which returns no text for PDFs (that needs `pdf.js`, run separately via the service worker); asking without summarizing first failed outright with "Could not extract enough page content to answer." Both paths now reuse or re-extract the real PDF text correctly.
- The model-progress banner ("Summarizing part 2 of 3...", "Reconnecting to local model...") no longer lingers indefinitely after the job finishes. It previously only auto-hid on reaching 100% download progress, which text-only status messages never report.
- Copy buttons for the summary and the Ask answer now reappear correctly after reopening the popup on a cached/resumed result, instead of staying hidden (and, for the answer, copying nothing even if manually revealed).
- Starting a new summarize or ask while a previous one was still generating now cancels the previous job, instead of leaving it running in the background for up to two minutes and racing the new one to update the DOM.
- A stale cross-build provider setting (e.g. `"webllm"` left over in a Firefox profile) no longer silently fails to generate suggested questions; it's now normalized the same way the main provider selection already was.
- Summarizing or asking about a browser-internal page (`chrome://`, `about:`, etc.) now shows a clear "Apogee can't read this page" message instead of the raw low-level error `chrome.scripting.executeScript` throws for those.

### Security

- Tightened the Ollama host allowlist to exactly match what's actually reachable/declared: dropped `https:` and the IPv6 `[::1]` literal, which used to pass validation but could never really be fetched (blocked by the manifest's own CSP on Firefox, and not declared in `host_permissions` either way).
- Narrowed the YouTube caption-URL allowlist from `*.google.com` (far wider than captions are ever actually served from) down to `*.youtube.com` / `*.googlevideo.com`.
- Added Telegram, Slack, Discord, and Microsoft Teams to the list of hosts whose content is never persisted to disk regardless of the history setting (previously covered Gmail, Outlook, Proton Mail, Yahoo Mail, Google Messages, and WhatsApp Web).

## [0.1.7] - 2026-07-19

### Added

- **In-browser AI on Firefox via Transformers.js.** Firefox has no `browser.offscreen` API, so WebLLM (WebGPU) can never run there; Firefox now gets its own in-browser provider instead, running ONNX models on-device via WebAssembly (no offscreen document or dedicated Worker required). Ships with three models (SmolLM2 360M, default; Qwen 2.5 0.5B; Llama 3.2 1B), selectable from the same settings UI as WebLLM. Works well on modern/fast CPUs; on older or low-power hardware, Local Ollama remains the faster option.
- **Retrieval-augmented "Ask" answers.** Instead of truncating long pages to the first ~8000 characters, Apogee now embeds the page locally (a small on-device model) and answers using only the passages most relevant to the question, so questions about content buried deep in long articles, PDFs, or video transcripts are answered correctly. Falls back to the previous truncation behavior if embedding is unavailable (and always on Firefox, which has no offscreen document to run it in).
- **Live Ollama model list.** Local Ollama settings now show whatever models you've actually pulled (via Ollama's own `/api/tags`), not just the 4 hardcoded ones. Falls back to that hardcoded list when Ollama isn't reachable yet, and never silently drops your currently-selected model even if it's missing from a live response.
- **Per-model chunk sizing for summarization.** Chunk size for Local Ollama models now scales with that model's context window (matched by family, e.g. `llama3.1`, `qwen2.5`, `gemma3`) instead of one fixed size for every model, so capable models need fewer passes over long content. WebLLM's in-browser models are unaffected, they share the same small context window regardless of which one is picked.

### Fixed

- SponsorBlock sponsor-segment lookups now work on the Firefox build: the background page's fetches are bound by the extension CSP there (unlike Chrome's service worker), and `sponsor.ajay.app` was missing from the Firefox `connect-src`, so every lookup silently fell back to the local phrase heuristic.
- The Transformers.js engine now disposes a failed engine before reloading, instead of leaking its WASM memory (hundreds of MB of model weights) for the life of the background page.
- A failed suggested-questions job (e.g. a storage write hitting quota) no longer permanently blocks prompt regeneration for that page.
- Cached view state and extracted page content no longer store the raw page URL on disk; only a hash is kept. Cache keys were already hashed (URLs can carry session tokens in their query strings), but a plaintext copy lingered inside the stored values, undermining that.
- A stale or unknown provider setting (e.g. carried over from the other browser's build) now falls back to this build's in-browser provider instead of routing to one that can't run here.
- The README's privacy section now discloses the SponsorBlock lookup and covers the Firefox WASM inference path; the in-browser "Connected" status for Transformers.js now reflects actual WASM availability.

### Security

- The Ollama status/model-list probe now enforces the same loopback-only host validation as every other Ollama request. Previously a non-loopback URL saved in the host setting would be fetched (`/api/tags`) on every popup open, the one gap in the extension's own SSRF rule.

## [0.1.6] - 2026-07-17

### Changed

- **Local Ollama mode now connects directly to Ollama's HTTP API from the extension.** There's no separate backend process to install or run anymore, the extension talks to `http://127.0.0.1:11434` itself (see the README's "Advanced: Local Ollama Mode" section for the one-time `OLLAMA_ORIGINS` setup this requires).
- PDF summarization now extracts text fully client-side via `pdf.js`, and works in both WebLLM and Local Ollama modes (previously Local Ollama only, via the backend).

### Removed

- The `apogee-backend` Node.js server package, superseded by the direct Ollama connection above.

### Added

- ESLint + Prettier tooling (`npm run lint` / `npm run format`) and a GitHub Actions CI workflow running format checks, lint, tests, and the build on every push/PR.
- `CONTRIBUTING.md` and this changelog.

## [0.1.5] - 2026-07-16

- Backend Node port, security/reliability hardening, docs.

## [0.1.4] - 2026-07-15

- Privacy controls, YouTube transcript, and UI fixes.
- Suggested questions moved to a background job with improved state management.
- Popup view now persists across reopens; summarize/ask jobs decoupled from the popup's lifetime.
- Closed an SSRF redirect bypass, tightened CORS/local-file exposure, and hardened PDF error handling.

## [0.1.3] - 2026-07-13

- Cleaned up unused code and dependencies.
- Fixed a duplicate `MAX_CHUNK_CHARS` declaration in `chunk.js`.
- Merged WebLLM bug fixes and performance improvements: UUID stream IDs, escaped HTML output, a FIFO-bounded summary cache, chunked/truncated prompts, and an offscreen-document idle keep-alive.
- Added Dia browser install instructions.

## [0.1.2] - 2026-07-10

- Fixed an AMO (addons.mozilla.org) submission issue and a caching bug.

## [0.1.1] - 2026-07-09

- Added WebLLM/WebGPU in-browser inference support.
- Added an AWS deployment option for the backend.
- Scoped extension permissions to the active tab and locked network egress to loopback.
- Hardened PDF path checks, an XSS issue in the loading indicator, and the markdown regex; improved streaming UX and error display.
- Fixed macOS/Chrome compatibility issues.

## [0.1.0] - 2026-06-24

- Initial release.
