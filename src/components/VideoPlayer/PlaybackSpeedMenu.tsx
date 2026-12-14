import { FC } from 'react'

import { PLAYBACK_SPEED_LIST } from './constants'
import { PlaybackSpeedMenuProps } from './PlaybackSpeedMenu.interface'
import {
  StyledPlaybackMenuWrapper,
  StyledPlaybackMenu,
  StyledPlaybackSpeedItem,
  StyledMenuTrigger,
} from './PlaybackSpeedMenu.styles'
import useMenuToggle from './useMenuToggle'
import { MeterIcon, VideoCheckmarkIcon } from '../../icons'
import { translateOr } from '../Providers/TranslationProvider/translateOr'
import { useTranslation } from '../Providers/TranslationProvider/TranslationProvider'

// English for hosts without these keys
const FALLBACKS: Record<string, string> = {
  'general.playback_speed': 'Playback Speed',
  'general.normal': 'Normal',
  'playback_speed.2x': '2x',
  'playback_speed.1_75x': '1.75x',
  'playback_speed.1_5x': '1.5x',
  'playback_speed.1_25x': '1.25x',
  'playback_speed.1x': '1x',
  'playback_speed.0_75x': '0.75x',
  'playback_speed.0_5x': '0.5x',
}

const PlaybackSpeedMenu: FC<PlaybackSpeedMenuProps> = ({
  playbackSpeed,
  onPlaybackSpeedChange,
  menuWrapperClassName,
  labelIconClassName,
  customMenuWrapperStyles,
  customMenuStyles,
}) => {
  const { menuRef, isVisible: isMenuActive, menuPosition, toggleMenu } = useMenuToggle()
  const { t } = useTranslation()
  const getTranslationFallback = (key: string): string => translateOr(t, key, FALLBACKS[key] ?? key)

  return (
    <StyledPlaybackMenuWrapper
      ref={menuRef}
      className={menuWrapperClassName}
      style={customMenuWrapperStyles}
    >
      <StyledMenuTrigger
        aria-label={getTranslationFallback('general.playback_speed')}
        aria-haspopup='menu'
        aria-expanded={isMenuActive}
        onClick={toggleMenu}
      >
        <MeterIcon className={labelIconClassName} />
      </StyledMenuTrigger>

      {isMenuActive && (
        <StyledPlaybackMenu role='menu' $position={menuPosition} style={customMenuStyles}>
          <h2>{getTranslationFallback('general.playback_speed')}</h2>
          {PLAYBACK_SPEED_LIST.map(({ label, value }, index) => (
            <StyledPlaybackSpeedItem
              key={index}
              role='menuitemradio'
              aria-checked={value === playbackSpeed}
              onClick={(): void => {
                onPlaybackSpeedChange(value)
                toggleMenu()
              }}
            >
              {getTranslationFallback(label)}
              {value === playbackSpeed && <VideoCheckmarkIcon />}
            </StyledPlaybackSpeedItem>
          ))}
        </StyledPlaybackMenu>
      )}
    </StyledPlaybackMenuWrapper>
  )
}

export default PlaybackSpeedMenu
