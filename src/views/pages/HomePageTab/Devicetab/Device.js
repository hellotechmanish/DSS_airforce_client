// Import Server Component
import React, { Suspense, lazy, useEffect, useState } from "react";
import PropTypes from "prop-types";
import { Tabs, Tab, Typography, Grid } from "@mui/material";

// Import Custom Component
import Viewprofile from "../viewprofielDiialog";
import { API } from "../../../../lib/endpoint";
import { GET } from "../../../../lib/request";

const DeviceGraph = lazy(() => import("./DeviceGraph"));

function TabPanel(props) {
  const { children, value, index, ...other } = props;

  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`simple-tabpanel-${index}`}
      aria-labelledby={`simple-tab-${index}`}
      {...other}
    >
      {value === index && <div className="w-full">{children}</div>}
    </div>
  );
}

TabPanel.propTypes = {
  children: PropTypes.node,
  index: PropTypes.number.isRequired,
  value: PropTypes.number.isRequired,
};
function a11yProps(index) {
  return {
    id: `simple-tab-${index}`,
    "aria-controls": `simple-tabpanel-${index}`,
  };
}

const getDeviceTempValue = (device) =>
  Number(
    device?.TempValues?.DATASTREAMS?.[0]?.value ??
      device?.DATASTREAMS?.[0]?.value ??
      device?.temp ??
      0,
  );

const getDeviceHumValue = (device) =>
  Number(
    device?.HumValues?.DATASTREAMS?.[0]?.value ??
      device?.DATASTREAMS?.[0]?.value ??
      device?.humidity ??
      0,
  );

function App({ deviceID, value1, setValue1, value }) {
  const [deviceID2, setDeviceID2] = useState(null);
  const [sensor, setSensor] = useState("RES");
  const [sensorValue, setSensorValue] = useState(null);
  const [showGraph, setShowGraph] = useState(false);
  const intervalId = React.useRef(sensor);

  const getDeviceById = async (deviceID) => {
    if (!deviceID) {
      console.warn("Skipped API call, invalid deviceID:", deviceID);
      return;
    }
    try {
      const res = await GET(API.DEVICE.GET_BY_ID(deviceID));

      if (!res || res.msg === "deviceID not found") {
        console.warn("Device not found:", deviceID);
        setSensorValue({});
        return;
      }

      setSensorValue(res?.msg || {});
    } catch (error) {
      console.error("API call failed:", error);
      setSensorValue({});
    }
  };

  const handleChange2 = (event, newValue) => {
    setValue1(newValue);

    const selectedId = deviceID[newValue]?._id;

    if (!selectedId) {
      console.warn("Invalid selection:", newValue);
      return;
    }

    setDeviceID2(selectedId);
    setSensor("RES");
  };

  useEffect(() => {
    if (deviceID?.length > 0) {
      setDeviceID2(deviceID[0]._id);
    }
  }, [deviceID]);

  useEffect(() => {
    if (deviceID2) {
      getDeviceById(deviceID2);
    }
  }, [deviceID2]);

  useEffect(() => {
    setShowGraph(false);
  }, [deviceID2]);

  useEffect(() => {
    if (showGraph) {
      return undefined;
    }

    setShowGraph(false);

    if (!sensorValue?._id || deviceID2 !== sensorValue._id) {
      return undefined;
    }

    if ("requestIdleCallback" in window) {
      const idleId = window.requestIdleCallback(() => setShowGraph(true), {
        timeout: 1500,
      });

      return () => window.cancelIdleCallback(idleId);
    }

    const timeoutId = window.setTimeout(() => {
      setShowGraph(true);
    }, 200);

    return () => window.clearTimeout(timeoutId);
  }, [deviceID2, sensorValue, showGraph]);

  useEffect(() => {
    if (!deviceID2) return;

    const interval = setInterval(() => {
      getDeviceById(deviceID2);
    }, 10000);

    return () => clearInterval(interval);
  }, [deviceID2]);

  const SensorTypeChange = (newValue) => {
    setSensor(newValue);
  };

  return (
    <>
      <Grid container className="widthLR-90 ">
        {/* show device name and view profile button in device tab */}

        <Grid
          container
          direction="row"
          justifyContent="space-between"
          alignItems="center"
        >
          <Grid item xs={12}>
            {" "}
            {/*  full width */}
            <Tabs
              value={value1}
              onChange={handleChange2}
              className="Tabs-dashboard2"
              variant="scrollable" //  always scrollable
              scrollButtons="auto" //  left/right buttons auto
              allowScrollButtonsMobile //  mobile pe bhi arrows
              aria-label="scrollable auto tabs example"
              sx={{
                width: "100%", //  full parent width
                minHeight: "48px",
                "& .MuiTabs-flexContainer": {
                  alignItems: "center",
                },
              }}
            >
              {deviceID?.length > 0 ? (
                deviceID?.map((item, index) => {
                  return (
                    <Tab
                      key={index}
                      style={{ minWidth: 100 }} //  thoda proper width
                      className="Tab-dashboardlabel2 fs-16 mr-20 hover"
                      {...a11yProps(index)}
                      label={
                        <span className="text-sm font-semibold text-gray-800 tracking-wide">
                          {item?.deviceName}
                        </span>
                      }
                    />
                  );
                })
              ) : (
                <Tab
                  className="Tab-dashboardlabel2 fs-16 mr-20 hover"
                  label={<Typography>No Device Assign</Typography>}
                />
              )}
            </Tabs>
          </Grid>
        </Grid>

        {/* Responsive selected-sensor live view */}
        <Grid container className="mt-16 w-full">
          <TabPanel
            value={value1}
            index={value1}
            className="w-full min-w-0"
          >
            <section className="mt-4 w-full overflow-hidden rounded-lg border border-slate-200 bg-white">
              <div className="flex flex-col gap-3 bg-slate-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Device
                  </p>
                  <p className="truncate text-base font-semibold text-slate-900">
                    {sensorValue?.deviceName || "No device selected"}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <span className="rounded-full bg-blue-900 px-3 py-1 text-xs font-bold text-white">
                    {sensor || "RES"}
                  </span>
                  <Typography className="blue-typo cursor-pointer text-sm font-medium">
                    <Viewprofile sensorValue={sensorValue} deviceID2={deviceID2} />
                  </Typography>
                </div>
              </div>

              {(() => {
                const resStreams = sensorValue?.ResValues?.DATASTREAMS;
                const nerStreams = sensorValue?.NerValues?.DATASTREAMS;
                const vmrStreams = sensorValue?.VmrValues?.DATASTREAMS;
                const spdStreams = sensorValue?.SpdValues?.DATASTREAMS;

                if (sensor === "RES") {
                  if (!Array.isArray(resStreams) || resStreams.length === 0) {
                    return (
                      <div className="px-4 py-8 text-center text-sm text-slate-500">
                        No Resistance data available
                      </div>
                    );
                  }

                  return (
                    <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                      {resStreams.map((item, index) => {
                        const value = Number(item?.value ?? Object.values(item || {})[1] ?? 0);
                        const high = value > Number(sensorValue?.resSensorsThreshold || 0);
                        return (
                          <div
                            key={`res-${index}`}
                            className={`rounded-lg border p-4 shadow-sm ${high ? "border-red-400 bg-red-50" : "border-slate-200 bg-white"}`}
                          >
                            <div className="mb-2 flex items-center justify-between gap-2">
                              <span className="font-semibold text-slate-800">R{index + 1}</span>
                              {high && <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">HIGH</span>}
                            </div>
                            <p className={`text-lg font-bold ${high ? "text-red-600" : "text-slate-900"}`}>
                              {value} Ω
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  );
                }

                if (sensor === "NER") {
                  if (!Array.isArray(nerStreams) || nerStreams.length === 0) {
                    return (
                      <div className="px-4 py-8 text-center text-sm text-slate-500">
                        No GN data available
                      </div>
                    );
                  }

                  return (
                    <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                      {nerStreams.map((item, index) => {
                        const value = Number(item?.value ?? Object.values(item || {})[1] ?? 0);
                        const high = value > Number(sensorValue?.nerSensorsThreshold || 0);
                        return (
                          <div
                            key={`ner-${index}`}
                            className={`rounded-lg border p-4 shadow-sm ${high ? "border-red-400 bg-red-50" : "border-slate-200 bg-white"}`}
                          >
                            <div className="mb-2 flex items-center justify-between gap-2">
                              <span className="font-semibold text-slate-800">GN{index + 1}</span>
                              {high && <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">HIGH</span>}
                            </div>
                            <p className={`text-lg font-bold ${high ? "text-red-600" : "text-slate-900"}`}>
                              {value} V
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  );
                }

                if (sensor === "VMR") {
                  if (!Array.isArray(vmrStreams) || vmrStreams.length === 0) {
                    return (
                      <div className="px-4 py-8 text-center text-sm text-slate-500">
                        No Phase Meter data available
                      </div>
                    );
                  }

                  const labels = ["R", "Y", "B", "RY", "YB", "RB"];
                  const thresholdKeys = ["r", "y", "b", "ry", "yb", "rb"];
                  return (
                    <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
                      {vmrStreams.map((item, index) => (
                        <div key={`vmr-${index}`} className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
                          <p className="mb-3 font-semibold text-slate-800">PH{index + 1}</p>
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                            {labels.map((label, phaseIndex) => {
                              const value = Number(item?.value?.[phaseIndex]?.value ?? 0);
                              const threshold = Number(sensorValue?.vmrSensorsThreshold?.[thresholdKeys[phaseIndex]] || 0);
                              const high = value > threshold;
                              return (
                                <div
                                  key={label}
                                  className={`rounded-md border p-2 text-center ${high ? "border-red-400 bg-red-50" : "border-slate-200 bg-slate-50"}`}
                                >
                                  <div className="mb-1 flex items-center justify-between gap-1">
                                    <span className="text-xs font-semibold text-slate-600">{label}</span>
                                    {high && <span className="text-[9px] font-bold text-red-600">HIGH</span>}
                                  </div>
                                  <p className={`text-sm font-bold ${high ? "text-red-600" : "text-slate-900"}`}>
                                    {value} V
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                }

                if (sensor === "SPD") {
                  if (!Array.isArray(spdStreams) || spdStreams.length === 0) {
                    return (
                      <div className="px-4 py-8 text-center text-sm text-slate-500">
                        No SPD data available
                      </div>
                    );
                  }

                  return (
                    <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                      {spdStreams.map((item, index) => {
                        const value = Number(item?.value ?? 0);
                        const high = value > Number(sensorValue?.spdSensorsThreshold || 0);
                        return (
                          <div
                            key={`spd-${index}`}
                            className={`rounded-lg border p-4 shadow-sm ${high ? "border-red-400 bg-red-50" : "border-slate-200 bg-white"}`}
                          >
                            <div className="mb-2 flex items-center justify-between gap-2">
                              <span className="font-semibold text-slate-800">SPD{index + 1}</span>
                              {high && <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">HIGH</span>}
                            </div>
                            <p className={`text-lg font-bold ${high ? "text-red-600" : "text-slate-900"}`}>
                              {value} KA
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  );
                }

                if (sensor === "TEMP" || sensor === "HUM") {
                  const isTemp = sensor === "TEMP";
                  const value = isTemp ? getDeviceTempValue(sensorValue) : getDeviceHumValue(sensorValue);
                  return (
                    <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                      <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                        <p className="mb-2 font-semibold text-slate-800">
                          {isTemp ? "Temperature" : "Humidity"}
                        </p>
                        <p className="text-lg font-bold text-slate-900">
                          {value.toFixed(2)} {isTemp ? "°C" : "%"}
                        </p>
                      </div>
                    </div>
                  );
                }

                return (
                  <div className="px-4 py-8 text-center text-sm text-slate-500">
                    No live data available for this sensor
                  </div>
                );
              })()}
            </section>

            {sensorValue &&
              sensor &&
              deviceID2 === sensorValue._id &&
              (showGraph ? (
                <Suspense
                  fallback={
                    <div className="mt-8 h-80 rounded-xl bg-slate-100 animate-pulse" />
                  }
                >
                  <DeviceGraph
                    device={sensorValue}
                    deviceID2={deviceID2}
                    sensor={sensor}
                    setSensor={setSensor}
                    SensorTypeChange={SensorTypeChange}
                    intervalId={intervalId}
                  />
                </Suspense>
              ) : (
                <div className="mt-8 h-80 rounded-xl bg-slate-100 animate-pulse" />
              ))}
          </TabPanel>
        </Grid>
      </Grid>
    </>
  );
}

export default App;
