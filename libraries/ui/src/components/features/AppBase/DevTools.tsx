import { useContext } from 'react'
import { motion, useDragControls } from 'framer-motion'

import Select from '../../forms/Select'
import Button from '../../interaction/Button'
import TextInput from '../../forms/TextInput'
import H6 from '../../typography/H6'
import { RouterContext } from '../../../context/router'

import i18n from './i18n'
import useDevTools, { DEV_TOOLS_ROUTES } from './useDevTools'

import './AppBase.css'

export default function AppLoading() {
  const { location, navigate } = useContext(RouterContext)
  const dragControls = useDragControls()
  const {
    mediaServerUserLoggedIn,
    cloudUserLoggedIn,
    typedAction,
    setTypedAction,
    dispatchTypedAction,
    copyLocalToken,
    copyCloudToken,
    refreshLocalToken,
    refreshCloudToken,
    reset,
  } = useDevTools()

  function startDrag(event) {
    dragControls.start(event)
  }

  return (
    <motion.div className="developer-tools" drag dragListener={false} dragControls={dragControls} dragMomentum={false}>
      <div className="title-bar">
        <H6>{i18n['dev-tools.title']['en']}</H6>
        <motion.div onPointerDown={startDrag}>
          <i className="grab fas fa-grip-vertical" />
        </motion.div>
      </div>
      <div className="developer-tools-list">
        <p className="developer-tools-current-route">{i18n['dev-tools.current-route']['en']} <strong>{location.pathname}</strong></p>
        <ul>
          <li>{i18n['dev-tools.home-server-user-logged-in']['en']} <strong>{mediaServerUserLoggedIn?.toString()}</strong></li>
          <li>{i18n['dev-tools.cloud-user-logged-in']['en']} <strong>{cloudUserLoggedIn?.toString()}</strong></li>
        </ul>
        <div className="developer-tools-list">
          <div>
            <span>{i18n['dev-tools.go-to']['en']}</span>
            <Select
              multi={false}
              onChange={(v) => { if (v) navigate(v) }}
              options={Object.fromEntries(DEV_TOOLS_ROUTES.map((route) => [route, route]))}
            />
          </div>
        </div>
        <div className="developer-tools-list">
          <span>{i18n['dev-tools.dispatch.label']['en']}</span>
          <TextInput value={typedAction} onChange={(v) => setTypedAction(v)} />
          <Button onClick={() => dispatchTypedAction() }>{i18n['dev-tools.dispatch.button']['en']}</Button>
        </div>
        <div className="hr" />
        <div className="developer-tools-list">
          <p className="tolkien-warning">
            {i18n['dev-tools.tolkien.warning']['en']}
          </p>
          <Button onClick={copyLocalToken}>{i18n['dev-tools.copy-local-tolkien.button']['en']}</Button>
          <Button onClick={copyCloudToken}>{i18n['dev-tools.copy-cloud-tolkien.button']['en']}</Button>
          <Button onClick={refreshLocalToken}>{i18n['dev-tools.refresh-tolkien.button']['en']}</Button>
          <Button onClick={refreshCloudToken}>{i18n['dev-tools.refresh-cloud-tolkien.button']['en']}</Button>
          <Button onClick={reset}>{i18n['dev-tools.reset.button']['en']}</Button>
        </div>
      </div>
    </motion.div>
  )
}
