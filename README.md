# Wheels Up · Holiday Face Studio

The iPhone-ready **Holiday Face Studio** for the Wheels Up holiday lobby screens.

- `masks/`: Santa, Rudolph and Frosty face masks, 5 frames and 5 holiday backgrounds. Take a photo, then download or share it.
  - The camera works in iPhone/iPad Safari, Chrome and Android: HTTPS, the camera starts from a tap, and the video plays inline.
  - Face tracking and background replacement use MediaPipe and run entirely on the device. Nothing is uploaded.
  - If face tracking can't load, people can drag the mask into place by hand.
- The site root redirects to the original Holiday in the Sky experience at https://wheels-up-holiday-in-the-sky.pengame.chatgpt.site/

Face Studio: https://mrimagemakers.github.io/WheelsUpHolidayFlyer/masks/

Libraries bundled in `vendor/`: MediaPipe Tasks Vision (Apache 2.0). Face and segmentation models load from Google's MediaPipe model storage.
