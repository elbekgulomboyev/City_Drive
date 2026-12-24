# Android
The signed APK of the exported release is already preserved in download/parts.
Run `python android/extract_apk.py` from the root to recover it, with no signing key required.

The Python scripts contain the original SDK-independent Android WebView build logic.
They are supplied for inspection and future builds. build_apk.py takes positional arguments:
`old.apk staging-directory icon.png output.apk private-signing-key.pem`.
Requirements: Python, cryptography, ImageMagick (magick), OpenSSL. The APK requires the original private key to support updating the installed signed application. Do not upload keys to GitHub. Stage only web runtime files (index.html, engine*.js, assets/ and city/) to avoid embedding the separate APK download package or build scripts. The included build script currently preserves the published versionCode 167. For a future Android update, increment it and versionName. The new build process on your own computer has not been tested. 
