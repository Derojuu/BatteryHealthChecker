"use client";
import React, { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

declare const pendo: { track: (event: string, properties?: Record<string, unknown>) => void };

export default function BatteryHealthChecker() {
  const [reportFile, setReportFile] = useState<File | null>(null);
  const [health, setHealth] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setReportFile(file);
      setError(null);
      setHealth(null);

      if (typeof pendo !== "undefined") {
        pendo.track("battery_report_uploaded", {
          fileType: file.name.split(".").pop()?.toLowerCase() || "unknown",
          fileName: file.name,
          fileSize: file.size,
        });
      }
    }
  };

  const parseBatteryReport = async () => {
    if (!reportFile) return;

    const fileType = reportFile.name.split(".").pop()?.toLowerCase() || "unknown";

    try {
      const text = await reportFile.text();
      let reportSource = "windows";
      // Try Windows PowerCfg HTML report first
      let designCapacityMatch = text.match(/DESIGN CAPACITY\s*([^\n]*)/i);
      let fullChargeCapacityMatch = text.match(/FULL CHARGE CAPACITY\s*([^\n]*)/i);

      // If not found, try Mac system_profiler TXT report
      if (!designCapacityMatch || !fullChargeCapacityMatch) {
        reportSource = "mac";
        // Mac: look for lines like "  Design Capacity: 5263 mAh" and "  Full Charge Capacity: 4200 mAh"
        designCapacityMatch = text.match(/Design Capacity:\s*(\d+)/i);
        fullChargeCapacityMatch = text.match(/Full Charge Capacity:\s*(\d+)/i);
      }

      if (designCapacityMatch && fullChargeCapacityMatch) {
        // For Mac, match[1] is the number; for Windows, match[1] is the string with number and unit
        const designCapacity = parseCapacity(designCapacityMatch[1]);
        const fullChargeCapacity = parseCapacity(fullChargeCapacityMatch[1]);

        if (!designCapacity || !fullChargeCapacity) {
          setError("Could not parse capacity values correctly.");
          if (typeof pendo !== "undefined") {
            pendo.track("battery_report_parse_failed", {
              errorMessage: "Could not parse capacity values correctly.",
              errorType: "parse_error",
              fileType,
              fileName: reportFile.name,
              fileSize: reportFile.size,
            });
          }
          return;
        }

        const calculatedHealth = (fullChargeCapacity / designCapacity) * 100;
        const healthPct = Number(calculatedHealth.toFixed(2));
        setHealth(healthPct);

        if (typeof pendo !== "undefined") {
          pendo.track("battery_health_calculated", {
            healthPercentage: healthPct,
            healthStatus: healthPct >= 90 ? "good" : healthPct >= 70 ? "fair" : healthPct >= 60 ? "poor" : "critical",
            designCapacity,
            fullChargeCapacity,
            fileType,
            reportSource,
          });
        }
      } else {
        setError("Capacity values not found in file.");
        if (typeof pendo !== "undefined") {
          pendo.track("battery_report_parse_failed", {
            errorMessage: "Capacity values not found in file.",
            errorType: "not_found",
            fileType,
            fileName: reportFile.name,
            fileSize: reportFile.size,
          });
        }
      }
    } catch (err) {
      console.error(err);
      setError("Failed to read or parse the report file.");
      if (typeof pendo !== "undefined") {
        pendo.track("battery_report_parse_failed", {
          errorMessage: "Failed to read or parse the report file.",
          errorType: "read_error",
          fileType,
          fileName: reportFile.name,
          fileSize: reportFile.size,
        });
      }
    }
  };

  const parseCapacity = (str: string): number | null => {
    const match = str.replace(/,/g, "").match(/(\d+)/);
    return match ? parseInt(match[1]) : null;
  };

  return (
    <div className="min-h-screen bg-gray-100 flex items-center justify-center p-6">
      <Card className="w-full max-w-xl">
        <CardHeader>
          <CardTitle>Laptop Battery Health Checker</CardTitle>
        </CardHeader>

        <CardContent className="space-y-6">
          <p className="text-sm text-gray-600">
            <strong>For Windows:</strong> Run this command as an administrator in your terminal:<br />
            <code className="block bg-gray-200 p-2 mt-2 mb-2">
              powercfg /batteryreport /output &quot;C:\battery-report.html&quot;
            </code>
            <strong>For Mac:</strong> Run this command as an administrator in your terminal:<br />
            <code className="block bg-gray-200 p-2 mt-2 mb-2">
              system_profiler SPPowerDataType &gt; battery-report.txt
            </code>
            Once the file is generated, -upload it below. Supported files: <b>battery-report.html</b> (Windows) or <b>battery-report.txt</b> (Mac).
          </p>

          <Input
            type="file"
            accept=".html,.txt"
            onChange={handleFileChange}
            className="w-full cursor-pointer"
            placeholder="Upload Battery Report"
            aria-label="Upload Battery Report"
            aria-describedby="battery-report-upload"
          />

          <Button onClick={parseBatteryReport} className="w-full mt-4" cursor-pointer>
            Calculate Health
          </Button>


          {health !== null && (
            <div
              className={
                `font-semibold text-lg mt-4 ` +
                (health >= 90
                  ? "text-green-700"
                  : health >= 70
                  ? "text-yellow-500"
                  : health >= 60
                  ? "text-orange-500"
                  : "text-red-600")
              }
            >
              Battery Health: {health}%
            </div>
          )}

          {error && <div className="text-red-600 mt-2">{error}</div>}
        </CardContent>
      </Card>
    </div>
  );
}
