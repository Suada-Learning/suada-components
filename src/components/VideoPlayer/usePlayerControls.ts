import { useState, useRef, useCallback, useEffect } from 'react'
import ReactPlayer from 'react-player'

import {
  UsePlayerControlsProps,
  ProgressState,
  UsePlayerControlsState,
  VideoState,
  KeyboardIndicatorState,
} from './Player.interface'

import { SEEK_INTERVAL_SECONDS } from './constants'
import {
  exitDocumentFullscreen,
  getFullscreenElement,
  requestElementFullscreen,
} from './fullscreenUtils'
import { SubtitleEntry, parseVTT } from './parseVtt'
import { FormatSecondsToTimeString } from './timeConversion'
import useEventListener from './useEventListener'
import { usePiP } from './usePiP'

let count = 0

// Default video state to ensure all properties are initialized
const defaultVideoState: VideoState = {
  muted: false,
  volume: 1,
  prevVolume: 0.3,
  playbackRate: 1.0,
  played: 0.0,
  seeking: false,
  buffer: true,
}

function usePlayerControls({
  startTime = 0,
  setLoading,
  handleTrackProgress,
  url,
  subtitleUrl,
  setIsPlaying,
  isPlaying,
  shouldPlayerBeFocusedOnSpaceClick,
}: UsePlayerControlsProps): UsePlayerControlsState {
  const [startPlayed, setStartPlayed] = useState<boolean>(false)
  const [videoState, setVideoState] = useState<VideoState>(defaultVideoState)
  const [isSubtitlesChecked, setIsSubtitlesChecked] = useState<boolean>(false)
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false)
  const [isControlsActive, setIsControlsActive] = useState<boolean>(false)
  const videoPlayerRef = useRef<ReactPlayer | null>(null)
  const controlRef = useRef<HTMLDivElement | null>(null)
  const playerContainerRef = useRef<HTMLDivElement | null>(null)
  const [subtitles, setSubtitles] = useState<SubtitleEntry[]>([])
  const [currentSubtitle, setCurrentSubtitle] = useState<string>('')
  const [keyboardIndicator, setKeyboardIndicator] = useState<KeyboardIndicatorState | null>(null)
  const lastSubtitleIndexRef = useRef<number | null>(null)
  const lastPlaybackTimeRef = useRef<number>(0)
  const lastCallTimeRef = useRef(Date.now())
  const keyboardIndicatorTimeoutRef = useRef<number | null>(null)

  // Use PiP context instead of local state
  const { isPiPActive, enterPiP, exitPiP, registerVideoElement, unregisterVideoElement } = usePiP()

  const { muted, volume, prevVolume, playbackRate, played, seeking } = videoState

  const currentTime = videoPlayerRef.current ? videoPlayerRef.current.getCurrentTime() : 0
  const duration = videoPlayerRef.current ? videoPlayerRef.current.getDuration() : 0

  const formatCurrentTime = FormatSecondsToTimeString(currentTime)
  const formatDuration = FormatSecondsToTimeString(duration)

  // Using previous method for old videos(we used to parse subtitles via link)
  useEffect(() => {
    // The player stays mounted across lessons and languages, so the previous video's captions must go first
    setSubtitles([])
    setCurrentSubtitle('')
    lastSubtitleIndexRef.current = null
    if (!subtitleUrl) return

    let isCurrent = true
    fetch(subtitleUrl)
      .then(response => response.text())
      .then(content => {
        if (isCurrent) setSubtitles(parseVTT(content))
      })
      .catch(error => {
        console.error('Error fetching external subtitles:', error)
      })

    return (): void => {
      isCurrent = false
    }
  }, [subtitleUrl])

  useEffect(() => {
    const handleFullscreenChange = (): void => {
      setIsFullscreen(!!getFullscreenElement())
    }

    const handlePiPEnter = (): void => {
      // Use context method to update global PiP state
      const videoElement = videoPlayerRef.current?.getInternalPlayer()
      if (videoElement && videoElement instanceof HTMLVideoElement) {
        enterPiP(videoElement, {
          url,
          currentTime: videoElement.currentTime,
          isPlaying,
          volume: videoState.volume,
          muted: videoState.muted,
        })
      }
    }

    const handlePiPLeave = (): void => {
      exitPiP()
    }

    document.addEventListener('fullscreenchange', handleFullscreenChange)
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange)
    document.addEventListener('enterpictureinpicture', handlePiPEnter)
    document.addEventListener('leavepictureinpicture', handlePiPLeave)

    // Add event listeners to the video element when it's available
    const videoElement = videoPlayerRef.current?.getInternalPlayer()
    if (videoElement && videoElement instanceof HTMLVideoElement) {
      videoElement.addEventListener('enterpictureinpicture', handlePiPEnter)
      videoElement.addEventListener('leavepictureinpicture', handlePiPLeave)

      // Register video element with PiP context
      registerVideoElement(videoElement)
    }

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange)
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange)
      document.removeEventListener('enterpictureinpicture', handlePiPEnter)
      document.removeEventListener('leavepictureinpicture', handlePiPLeave)

      // Clean up video element listeners using the captured reference
      if (videoElement && videoElement instanceof HTMLVideoElement) {
        videoElement.removeEventListener('enterpictureinpicture', handlePiPEnter)
        videoElement.removeEventListener('leavepictureinpicture', handlePiPLeave)
      }

      // Unregister video element from PiP context
      unregisterVideoElement()
    }
  }, [
    url,
    enterPiP,
    exitPiP,
    registerVideoElement,
    unregisterVideoElement,
    isPlaying,
    videoState.volume,
    videoState.muted,
  ]) // Re-run when URL changes to ensure proper cleanup and setup

  useEffect(() => {
    setStartPlayed(false)
  }, [url])

  useEffect(() => {
    const activeElement = document.activeElement
    const isEditableTarget =
      activeElement instanceof HTMLInputElement ||
      activeElement instanceof HTMLTextAreaElement ||
      (activeElement instanceof HTMLElement && activeElement.isContentEditable)

    if (!isEditableTarget) {
      playerContainerRef.current?.focus({ preventScroll: true })
    }
  }, [url])

  useEffect(
    () => () => {
      if (keyboardIndicatorTimeoutRef.current) {
        window.clearTimeout(keyboardIndicatorTimeoutRef.current)
      }
    },
    [],
  )

  // Cleanup effect to handle component unmounting while in PiP mode
  useEffect(() => {
    const currentVideoPlayerRef = videoPlayerRef.current

    return () => {
      // Check if we're in PiP mode when component unmounts
      if (document.pictureInPictureElement) {
        // Try to keep the video element alive by cloning it
        const videoElement = currentVideoPlayerRef?.getInternalPlayer()
        if (videoElement && videoElement instanceof HTMLVideoElement) {
          // Create a warning for the user that PiP will exit
          console.log('Component unmounting while in Picture-in-Picture mode')
        }
      }
    }
  }, [])

  const playPauseHandler = useCallback((): void => {
    setIsPlaying(prev => !prev)
  }, [setIsPlaying])

  const rewindHandler = useCallback((): void => {
    if (videoPlayerRef.current) {
      const current = videoPlayerRef.current.getCurrentTime()
      videoPlayerRef.current.seekTo(Math.max(current - SEEK_INTERVAL_SECONDS, 0))
    }
  }, [videoPlayerRef])

  const handleFastForward = useCallback((): void => {
    if (videoPlayerRef.current) {
      const current = videoPlayerRef.current.getCurrentTime()
      const duration = videoPlayerRef.current.getDuration()
      const nextTime = current + SEEK_INTERVAL_SECONDS
      videoPlayerRef.current.seekTo(duration ? Math.min(nextTime, duration) : nextTime)
    }
  }, [videoPlayerRef])

  const progressHandler = useCallback(
    async (state: ProgressState): Promise<void> => {
      if (count > 2) {
        if (controlRef.current) {
          // Hiding a focused control would drop keyboard focus to the page body
          if (controlRef.current.contains(document.activeElement)) {
            count = 0
          } else {
            controlRef.current.style.visibility = 'hidden'
            setIsControlsActive(false)
          }
        }
      } else if (
        controlRef.current &&
        controlRef.current.style.visibility === 'visible' &&
        isControlsActive
      ) {
        count += 1
      }

      // Only process external VTT subtitles if we have them and no HLS subtitles are active
      const videoElement = videoPlayerRef.current?.getInternalPlayer()
      const hasHLSSubtitles = videoElement?.textTracks?.length > 0

      if (subtitles.length > 0 && !hasHLSSubtitles && isSubtitlesChecked) {
        let currentSubtitleEntry: SubtitleEntry | undefined

        if (lastSubtitleIndexRef.current !== null) {
          if (state.playedSeconds > lastPlaybackTimeRef.current) {
            for (let i = lastSubtitleIndexRef.current; i < subtitles.length; i++) {
              const sub = subtitles[i]
              if (state.playedSeconds >= sub.start && state.playedSeconds <= sub.end) {
                currentSubtitleEntry = sub
                lastSubtitleIndexRef.current = i
                break
              }
            }
          } else {
            // The subtitle list can shrink (another language) while the remembered index still points past its end
            const startIndex = Math.min(lastSubtitleIndexRef.current, subtitles.length - 1)
            for (let i = startIndex; i >= 0; i--) {
              const sub = subtitles[i]
              if (state.playedSeconds >= sub.start && state.playedSeconds <= sub.end) {
                currentSubtitleEntry = sub
                lastSubtitleIndexRef.current = i
                break
              }
            }
          }
        }

        if (!currentSubtitleEntry) {
          currentSubtitleEntry = subtitles.find(
            sub => state.playedSeconds >= sub.start && state.playedSeconds <= sub.end,
          )

          if (currentSubtitleEntry) {
            lastSubtitleIndexRef.current = subtitles.indexOf(currentSubtitleEntry)
          }
        }

        lastPlaybackTimeRef.current = state.playedSeconds

        if (currentSubtitleEntry) {
          setCurrentSubtitle(currentSubtitleEntry.text)
        } else {
          setCurrentSubtitle('') // Clear subtitle if none should be displayed
          lastSubtitleIndexRef.current = null
        }
      }

      if (!seeking) {
        setVideoState(prev => ({ ...prev, ...state }))

        const currentTime = Math.floor(state.playedSeconds)
        const now = Date.now()

        // Check if 8 seconds have passed since the last API call
        if (now - lastCallTimeRef.current > 8000) {
          lastCallTimeRef.current = now
          handleTrackProgress(currentTime)
        }
      }
    },
    [seeking, handleTrackProgress, isControlsActive, subtitles, isSubtitlesChecked],
  )

  // Before metadata loads the duration is NaN, and the browser throws on a non-finite currentTime
  const canSeekTo = (fraction: number): boolean => {
    const duration = videoPlayerRef.current?.getDuration()
    return Number.isFinite(fraction) && Number.isFinite(duration)
  }

  const seekHandler = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const v = parseFloat(e.target.value) / 100
    if (!Number.isFinite(v)) return
    setVideoState(prev => ({ ...prev, played: v }))
    if (videoPlayerRef.current && canSeekTo(v)) {
      videoPlayerRef.current.seekTo(v)
    }
  }

  const seekMouseUpHandler = (): void => {
    setVideoState(prev => ({ ...prev, seeking: false }))
    if (videoPlayerRef.current && canSeekTo(videoState.played)) {
      videoPlayerRef.current.seekTo(videoState.played)
    }
  }

  const volumeChangeHandler = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const volume = e.target.value

    const newVolume = parseFloat(volume) / 100

    setVideoState(prev => ({
      ...prev,
      volume: newVolume,
      muted: newVolume === 0,
      prevVolume: newVolume === 0 ? 0.1 : newVolume,
    }))
  }

  const muteHandler = (): void => {
    if (videoState.muted) {
      setVideoState(prev => ({
        ...prev,
        muted: false,
        volume: prevVolume,
      }))
    } else {
      setVideoState(prev => ({
        ...prev,
        muted: true,
        prevVolume: volume,
        volume: 0,
      }))
    }
  }

  const onSeekMouseDownHandler = (): void => {
    setVideoState(prev => ({ ...prev, seeking: true }))
  }

  const mouseMoveHandler = (): void => {
    if (controlRef.current) {
      controlRef.current.style.visibility = 'visible'
      setIsControlsActive(true)
    }
    count = 0
  }

  const bufferStartHandler = useCallback((): void => {
    setVideoState(prev => ({ ...prev, buffer: true }))
  }, [setVideoState])

  const bufferEndHandler = useCallback(() => {
    if (startPlayed) {
      setVideoState(prev => ({ ...prev, buffer: false }))
      setIsPlaying(true)
    }
  }, [startPlayed, setVideoState, setIsPlaying])

  const onPlayerStart = useCallback(() => {
    if (videoPlayerRef.current && !startPlayed) {
      videoPlayerRef.current.seekTo(startTime)
      setStartPlayed(true)
    }
    setLoading(false)
  }, [startTime, startPlayed, setLoading])

  const handleFullScreen = (): void => {
    const playerContainer = playerContainerRef.current

    if (!playerContainer) {
      return
    }

    if (getFullscreenElement()) {
      exitDocumentFullscreen()
      return
    }

    const internalPlayer = videoPlayerRef.current?.getInternalPlayer()
    const videoElement = internalPlayer instanceof HTMLVideoElement ? internalPlayer : null
    requestElementFullscreen(playerContainer, videoElement)
  }

  const handlePictureInPicture = (): void => {
    const videoElement = videoPlayerRef.current?.getInternalPlayer()

    if (!videoElement || !(videoElement instanceof HTMLVideoElement)) {
      return
    }

    if (!document.pictureInPictureEnabled) {
      console.warn('Picture-in-Picture is not supported in this browser')
      return
    }

    if (isPiPActive) {
      // Exit PiP using context method
      exitPiP()
    } else {
      // Enter PiP using context method
      const pipVideoState = {
        url,
        currentTime: videoElement.currentTime,
        isPlaying,
        volume: videoState.volume,
        muted: videoState.muted,
      }

      enterPiP(videoElement, pipVideoState)
    }
  }

  const showKeyboardIndicator = useCallback((indicator: KeyboardIndicatorState): void => {
    setKeyboardIndicator(indicator)

    if (keyboardIndicatorTimeoutRef.current) {
      window.clearTimeout(keyboardIndicatorTimeoutRef.current)
    }

    keyboardIndicatorTimeoutRef.current = window.setTimeout(() => {
      setKeyboardIndicator(null)
    }, 900)
  }, [])

  const handleKeyDown = useCallback(
    (event: Event | KeyboardEvent): void => {
      if ('code' in event) {
        switch (event.code) {
          case 'ArrowLeft':
            event.preventDefault()
            if (videoPlayerRef.current) {
              const current = videoPlayerRef.current.getCurrentTime()
              videoPlayerRef.current.seekTo(Math.max(current - SEEK_INTERVAL_SECONDS, 0))
            }
            showKeyboardIndicator({
              type: 'seek-backward',
              position: 'left',
            })
            break
          case 'ArrowRight':
            event.preventDefault()
            if (videoPlayerRef.current) {
              const current = videoPlayerRef.current.getCurrentTime()
              const duration = videoPlayerRef.current.getDuration()
              const nextTime = current + SEEK_INTERVAL_SECONDS
              videoPlayerRef.current.seekTo(duration ? Math.min(nextTime, duration) : nextTime)
            }
            showKeyboardIndicator({
              type: 'seek-forward',
              position: 'right',
            })
            break
          case 'ArrowUp':
            event.preventDefault()
            setVideoState(prev => {
              const newVolume = Math.min(prev.volume + 0.1, 1)
              showKeyboardIndicator({
                type: 'volume-up',
                position: 'center',
                volume: newVolume,
              })

              return {
                ...prev,
                volume: newVolume,
                muted: newVolume === 0,
                prevVolume: newVolume === 0 ? 0.1 : newVolume,
              }
            })
            break
          case 'ArrowDown':
            event.preventDefault()
            setVideoState(prev => {
              const newVolume = Math.max(prev.volume - 0.1, 0)
              showKeyboardIndicator({
                type: 'volume-down',
                position: 'center',
                volume: newVolume,
              })

              return {
                ...prev,
                volume: newVolume,
                muted: newVolume === 0,
                prevVolume: newVolume === 0 ? 0.1 : newVolume,
              }
            })
            break
        }
      }
    },
    [setVideoState, showKeyboardIndicator],
  )

  const handleSpaceKeyDown = useCallback(
    (event: Event | KeyboardEvent): void => {
      if ('code' in event) {
        switch (event.code) {
          case 'Space':
            if (
              event.target &&
              (event.target instanceof HTMLInputElement ||
                event.target instanceof HTMLTextAreaElement)
            ) {
              break
            }

            event.preventDefault()
            playPauseHandler()
            break
        }
      }
    },
    [playPauseHandler],
  )

  const isPlayerFocused = (): boolean => {
    const focusedElement = document.activeElement
    return !!playerContainerRef.current?.contains(focusedElement)
  }

  const toggleSubtitlesCheck = (): void => setIsSubtitlesChecked(prev => !prev)

  useEventListener('keydown', handleKeyDown, playerContainerRef, isPlayerFocused)

  useEventListener(
    'keydown',
    handleSpaceKeyDown,
    shouldPlayerBeFocusedOnSpaceClick ? playerContainerRef : null,
    shouldPlayerBeFocusedOnSpaceClick ? isPlayerFocused : undefined,
  )

  return {
    mouseMoveHandler,
    playerContainerRef,
    playPauseHandler,
    handleFullScreen,
    handlePictureInPicture,
    videoPlayerRef,
    volume,
    muted,
    progressHandler,
    bufferStartHandler,
    bufferEndHandler,
    onPlayerStart,
    setVideoState,
    playbackRate,
    controlRef,
    rewindHandler,
    handleFastForward,
    formatCurrentTime,
    played,
    duration,
    onSeekMouseDownHandler,
    seekHandler,
    seekMouseUpHandler,
    muteHandler,
    volumeChangeHandler,
    formatDuration,
    isSubtitlesChecked,
    toggleSubtitlesCheck,
    isFullscreen,
    isPiPActive,
    isControlsActive,
    currentSubtitle,
    setCurrentSubtitle,
    keyboardIndicator,
    playing: isPlaying,
  }
}

export default usePlayerControls
