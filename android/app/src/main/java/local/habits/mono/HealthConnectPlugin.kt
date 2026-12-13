package local.habits.mono

import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.activity.result.ActivityResultLauncher
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.TotalCaloriesBurnedRecord
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.Period
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import kotlin.math.roundToInt
import kotlin.math.roundToLong

@CapacitorPlugin(name = "HealthConnect")
class HealthConnectPlugin : Plugin() {
    companion object {
        private const val PROVIDER_PACKAGE_NAME = "com.google.android.apps.healthdata"
    }

    private data class SleepAcc(
        var bedtime: Instant,
        var wake: Instant,
        var durationMin: Int,
        var deepMin: Int,
        var lightMin: Int,
        var remMin: Int,
        var awakeMin: Int,
        var hasStages: Boolean,
    )

    private val pluginScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var permissionLauncher: ActivityResultLauncher<Set<String>>? = null
    @Volatile
    private var pendingPermissionCall: PluginCall? = null

    private val exercisePermission = HealthPermission.getReadPermission(ExerciseSessionRecord::class)
    private val stepsPermission = HealthPermission.getReadPermission(StepsRecord::class)
    private val sleepPermission = HealthPermission.getReadPermission(SleepSessionRecord::class)
    private val distancePermission = HealthPermission.getReadPermission(DistanceRecord::class)
    private val activeCaloriesPermission =
        HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class)
    private val totalCaloriesPermission =
        HealthPermission.getReadPermission(TotalCaloriesBurnedRecord::class)

    private val allReadPermissions: Set<String> = setOf(
        exercisePermission,
        stepsPermission,
        sleepPermission,
        distancePermission,
        activeCaloriesPermission,
        totalCaloriesPermission,
    )

    private val coreReadPermissions: Set<String> = setOf(
        exercisePermission,
        stepsPermission,
        sleepPermission,
    )

    override fun load() {
        super.load()
        val hostActivity = activity ?: return
        try {
            val contract = PermissionController.createRequestPermissionResultContract()
            permissionLauncher = hostActivity.registerForActivityResult(contract) { granted ->
                val call = pendingPermissionCall
                pendingPermissionCall = null
                if (call != null) {
                    call.resolve(buildPermissionResult(granted))
                }
            }
        } catch (_: Exception) {
            permissionLauncher = null
        }
    }

    override fun handleOnDestroy() {
        super.handleOnDestroy()
        pendingPermissionCall?.reject("Plugin destroyed before permission request completed.")
        pendingPermissionCall = null
        pluginScope.cancel()
    }

    @PluginMethod
    fun getAvailability(call: PluginCall) {
        val ctx = context ?: run {
            call.reject("Missing Android context")
            return
        }
        val sdkStatus = HealthConnectClient.getSdkStatus(ctx, PROVIDER_PACKAGE_NAME)
        val status = when (sdkStatus) {
            HealthConnectClient.SDK_AVAILABLE -> "available"
            HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "update_required"
            else -> "unavailable"
        }
        val result = JSObject()
        result.put("status", status)
        result.put("sdkStatus", sdkStatus)
        call.resolve(result)
    }

    @PluginMethod
    override fun checkPermissions(call: PluginCall) {
        val ctx = context ?: run {
            call.reject("Missing Android context")
            return
        }
        val sdkStatus = HealthConnectClient.getSdkStatus(ctx, PROVIDER_PACKAGE_NAME)
        if (sdkStatus != HealthConnectClient.SDK_AVAILABLE) {
            call.resolve(buildPermissionResult(emptySet()))
            return
        }

        pluginScope.launch {
            try {
                val client = HealthConnectClient.getOrCreate(ctx.applicationContext)
                val granted = client.permissionController.getGrantedPermissions()
                call.resolve(buildPermissionResult(granted))
            } catch (ex: Exception) {
                call.reject("Failed to check Health Connect permissions: ${ex.message}", ex)
            }
        }
    }

    @PluginMethod
    override fun requestPermissions(call: PluginCall) {
        val ctx = context ?: run {
            call.reject("Missing Android context")
            return
        }
        val sdkStatus = HealthConnectClient.getSdkStatus(ctx, PROVIDER_PACKAGE_NAME)
        if (sdkStatus != HealthConnectClient.SDK_AVAILABLE) {
            call.reject("Health Connect is not available on this device (status=$sdkStatus).")
            return
        }

        val launcher = permissionLauncher ?: run {
            call.reject("Health Connect permission launcher is not initialized.")
            return
        }

        if (pendingPermissionCall != null) {
            call.reject("A Health Connect permission request is already in progress.")
            return
        }

        pendingPermissionCall = call
        val hostActivity = activity
        if (hostActivity == null) {
            pendingPermissionCall = null
            call.reject("Missing host Activity")
            return
        }

        hostActivity.runOnUiThread {
            try {
                launcher.launch(allReadPermissions)
            } catch (ex: Exception) {
                pendingPermissionCall = null
                call.reject("Unable to launch Health Connect permissions: ${ex.message}", ex)
            }
        }
    }

    @PluginMethod
    fun openHealthConnectSettings(call: PluginCall) {
        val hostActivity = activity ?: run {
            call.reject("Missing host Activity")
            return
        }

        hostActivity.runOnUiThread {
            try {
                val action = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                    "android.health.connect.action.MANAGE_HEALTH_PERMISSIONS"
                } else {
                    HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS
                }
                val intent = Intent(action).apply {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                        putExtra(Intent.EXTRA_PACKAGE_NAME, hostActivity.packageName)
                    }
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                try {
                    hostActivity.startActivity(intent)
                } catch (_: Exception) {
                    val fallback = Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    try {
                        hostActivity.startActivity(fallback)
                    } catch (_: Exception) {
                        val market = Intent(
                            Intent.ACTION_VIEW,
                            Uri.parse("market://details?id=$PROVIDER_PACKAGE_NAME"),
                        ).apply {
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                        hostActivity.startActivity(market)
                    }
                }
                call.resolve()
            } catch (ex: Exception) {
                call.reject("Unable to open Health Connect settings: ${ex.message}", ex)
            }
        }
    }

    @PluginMethod
    fun readRange(call: PluginCall) {
        val ctx = context ?: run {
            call.reject("Missing Android context")
            return
        }
        val sdkStatus = HealthConnectClient.getSdkStatus(ctx, PROVIDER_PACKAGE_NAME)
        if (sdkStatus != HealthConnectClient.SDK_AVAILABLE) {
            call.reject("Health Connect is not available on this device.")
            return
        }

        val startDateKey = call.getString("startDateKey")
        val endDateKey = call.getString("endDateKey")
        if (startDateKey.isNullOrBlank() || endDateKey.isNullOrBlank()) {
            call.reject("startDateKey and endDateKey are required (YYYY-MM-DD).")
            return
        }

        val zoneId = try {
            val tz = call.getString("timeZone")
            if (!tz.isNullOrBlank()) ZoneId.of(tz) else ZoneId.systemDefault()
        } catch (_: Exception) {
            ZoneId.systemDefault()
        }

        val startDate = try {
            LocalDate.parse(startDateKey, DateTimeFormatter.ISO_LOCAL_DATE)
        } catch (_: Exception) {
            call.reject("Invalid startDateKey (expected YYYY-MM-DD).")
            return
        }
        val endDate = try {
            LocalDate.parse(endDateKey, DateTimeFormatter.ISO_LOCAL_DATE)
        } catch (_: Exception) {
            call.reject("Invalid endDateKey (expected YYYY-MM-DD).")
            return
        }
        if (endDate.isBefore(startDate)) {
            call.reject("endDateKey must not be before startDateKey.")
            return
        }

        pluginScope.launch {
            try {
                val client = HealthConnectClient.getOrCreate(ctx.applicationContext)
                val granted = client.permissionController.getGrantedPermissions()

                val startLocalDateTime = startDate.atStartOfDay()
                val endLocalDateTime = endDate.plusDays(1).atStartOfDay()
                val startInstant = startLocalDateTime.atZone(zoneId).toInstant()
                val endInstant = endLocalDateTime.atZone(zoneId).toInstant()

                val workoutsArray = JSArray()
                val dailyArray = JSArray()
                val sleepArray = JSArray()

                if (granted.contains(exercisePermission)) {
                    val sessions = readAllRecords(
                        client,
                        ExerciseSessionRecord::class,
                        TimeRangeFilter.between(startInstant, endInstant),
                    )
                    // Bulk-read distance & active calories once for the whole range instead of calling
                    // client.aggregate() per workout session, which trips Health Connect rate-limit quotas.
                    val distanceRecords = if (sessions.isNotEmpty() && granted.contains(distancePermission)) {
                        try {
                            readAllRecords(
                                client,
                                DistanceRecord::class,
                                TimeRangeFilter.between(startInstant, endInstant),
                            )
                        } catch (_: Exception) {
                            emptyList()
                        }
                    } else {
                        emptyList()
                    }
                    val activeCaloriesRecords =
                        if (sessions.isNotEmpty() && granted.contains(activeCaloriesPermission)) {
                            try {
                                readAllRecords(
                                    client,
                                    ActiveCaloriesBurnedRecord::class,
                                    TimeRangeFilter.between(startInstant, endInstant),
                                )
                            } catch (_: Exception) {
                                emptyList()
                            }
                        } else {
                            emptyList()
                        }

                    for (session in sessions) {
                        val startZone = session.startZoneOffset ?: zoneId.rules.getOffset(session.startTime)
                        val sessionDateKey = session.startTime.atZone(zoneId).toLocalDate()
                            .format(DateTimeFormatter.ISO_LOCAL_DATE)
                        val durationSeconds = Duration.between(session.startTime, session.endTime)
                            .seconds
                            .coerceAtLeast(0L)

                        val sessionOrigin = session.metadata.dataOrigin.packageName
                        val item = JSObject()
                        item.put("id", session.metadata.id)
                        item.put("dateKey", sessionDateKey)
                        item.put("startedAt", session.startTime.atOffset(startZone).toString())
                        item.put("endedAt", session.endTime.atOffset(startZone).toString())
                        item.put("durationSeconds", durationSeconds)
                        item.put("sportType", mapExerciseType(session.exerciseType))
                        item.put("exerciseTypeCode", session.exerciseType)
                        if (!session.title.isNullOrBlank()) {
                            item.put("title", session.title)
                        }
                        if (!session.notes.isNullOrBlank()) {
                            item.put("notes", session.notes)
                        }
                        item.put("sourcePackage", sessionOrigin)
                        item.put("sourceProviderId", "healthConnect")

                        if (session.endTime.isAfter(session.startTime)) {
                            if (distanceRecords.isNotEmpty()) {
                                val meters = sumOverlappingMetric(
                                    records = distanceRecords,
                                    sessionStart = session.startTime,
                                    sessionEnd = session.endTime,
                                    preferredOrigin = sessionOrigin,
                                    getStart = { it.startTime },
                                    getEnd = { it.endTime },
                                    getOrigin = { it.metadata.dataOrigin.packageName },
                                    getValue = { it.distance.inMeters },
                                )
                                if (meters > 0.0) {
                                    item.put("distanceMeters", meters.roundToLong())
                                }
                            }
                            if (activeCaloriesRecords.isNotEmpty()) {
                                val kcal = sumOverlappingMetric(
                                    records = activeCaloriesRecords,
                                    sessionStart = session.startTime,
                                    sessionEnd = session.endTime,
                                    preferredOrigin = sessionOrigin,
                                    getStart = { it.startTime },
                                    getEnd = { it.endTime },
                                    getOrigin = { it.metadata.dataOrigin.packageName },
                                    getValue = { it.energy.inKilocalories },
                                )
                                if (kcal > 0.0) {
                                    item.put("caloriesKcal", kcal.roundToInt())
                                }
                            }
                        }

                        workoutsArray.put(item)
                    }
                }

                val dailyMetrics = mutableSetOf<androidx.health.connect.client.aggregate.AggregateMetric<*>>()
                if (granted.contains(stepsPermission)) {
                    dailyMetrics.add(StepsRecord.COUNT_TOTAL)
                }
                if (granted.contains(activeCaloriesPermission)) {
                    dailyMetrics.add(ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL)
                }
                if (granted.contains(totalCaloriesPermission)) {
                    dailyMetrics.add(TotalCaloriesBurnedRecord.ENERGY_TOTAL)
                }
                if (granted.contains(distancePermission)) {
                    dailyMetrics.add(DistanceRecord.DISTANCE_TOTAL)
                }

                if (dailyMetrics.isNotEmpty()) {
                    try {
                        val buckets = client.aggregateGroupByPeriod(
                            AggregateGroupByPeriodRequest(
                                metrics = dailyMetrics,
                                timeRangeFilter = TimeRangeFilter.between(
                                    startLocalDateTime,
                                    endLocalDateTime,
                                ),
                                timeRangeSlicer = Period.ofDays(1),
                            ),
                        )
                        for (bucket in buckets) {
                            val steps = bucket.result[StepsRecord.COUNT_TOTAL] ?: 0L
                            val activeKcal =
                                bucket.result[ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]
                                    ?.inKilocalories
                                    ?.roundToInt() ?: 0
                            val totalKcal =
                                bucket.result[TotalCaloriesBurnedRecord.ENERGY_TOTAL]
                                    ?.inKilocalories
                                    ?.roundToInt()
                            val distanceMeters =
                                bucket.result[DistanceRecord.DISTANCE_TOTAL]
                                    ?.inMeters
                                    ?.roundToLong()

                            if (
                                steps <= 0L &&
                                activeKcal <= 0 &&
                                (totalKcal ?: 0) <= 0 &&
                                (distanceMeters ?: 0L) <= 0L
                            ) {
                                continue
                            }

                            val dayKey = bucket.startTime.toLocalDate()
                                .format(DateTimeFormatter.ISO_LOCAL_DATE)
                            val dayObj = JSObject()
                            dayObj.put("dateKey", dayKey)
                            dayObj.put("steps", steps)
                            dayObj.put("activeCaloriesKcal", activeKcal)
                            if (totalKcal != null && totalKcal > 0) {
                                dayObj.put("totalCaloriesKcal", totalKcal)
                            }
                            if (distanceMeters != null && distanceMeters > 0L) {
                                dayObj.put("distanceMeters", distanceMeters)
                            }
                            dayObj.put("sourceProviderId", "healthConnect")
                            dailyArray.put(dayObj)
                        }
                    } catch (_: Exception) {
                    }
                }

                if (granted.contains(sleepPermission)) {
                    val sleepStartInstant = startInstant.minus(Duration.ofHours(16))
                    val sleepSessions = readAllRecords(
                        client,
                        SleepSessionRecord::class,
                        TimeRangeFilter.between(sleepStartInstant, endInstant),
                    )
                    val sleepByDate = linkedMapOf<String, SleepAcc>()
                    for (session in sleepSessions) {
                        val wakeLocalDate = session.endTime.atZone(zoneId).toLocalDate()
                        if (wakeLocalDate.isBefore(startDate) || wakeLocalDate.isAfter(endDate)) {
                            continue
                        }
                        val wakeDateKey = wakeLocalDate.format(DateTimeFormatter.ISO_LOCAL_DATE)

                        var deepSec = 0L
                        var lightSec = 0L
                        var remSec = 0L
                        var awakeSec = 0L
                        var asleepSec = 0L
                        val stages = session.stages
                        if (stages.isNotEmpty()) {
                            for (stage in stages) {
                                val sec = Duration.between(stage.startTime, stage.endTime)
                                    .seconds
                                    .coerceAtLeast(0L)
                                when (stage.stage) {
                                    SleepSessionRecord.STAGE_TYPE_DEEP -> {
                                        deepSec += sec
                                        asleepSec += sec
                                    }
                                    SleepSessionRecord.STAGE_TYPE_LIGHT -> {
                                        lightSec += sec
                                        asleepSec += sec
                                    }
                                    SleepSessionRecord.STAGE_TYPE_REM -> {
                                        remSec += sec
                                        asleepSec += sec
                                    }
                                    SleepSessionRecord.STAGE_TYPE_SLEEPING -> {
                                        asleepSec += sec
                                    }
                                    SleepSessionRecord.STAGE_TYPE_AWAKE,
                                    SleepSessionRecord.STAGE_TYPE_AWAKE_IN_BED,
                                    SleepSessionRecord.STAGE_TYPE_OUT_OF_BED -> {
                                        awakeSec += sec
                                    }
                                }
                            }
                        }

                        val totalMinutes = if (asleepSec > 0L) {
                            (asleepSec / 60.0).roundToInt()
                        } else {
                            (Duration.between(session.startTime, session.endTime)
                                .seconds
                                .coerceAtLeast(0L) / 60.0).roundToInt()
                        }

                        if (totalMinutes <= 0) continue

                        val existing = sleepByDate[wakeDateKey]
                        if (existing == null) {
                            sleepByDate[wakeDateKey] = SleepAcc(
                                bedtime = session.startTime,
                                wake = session.endTime,
                                durationMin = totalMinutes,
                                deepMin = (deepSec / 60.0).roundToInt(),
                                lightMin = (lightSec / 60.0).roundToInt(),
                                remMin = (remSec / 60.0).roundToInt(),
                                awakeMin = (awakeSec / 60.0).roundToInt(),
                                hasStages = stages.isNotEmpty(),
                            )
                        } else {
                            if (session.startTime.isBefore(existing.bedtime)) {
                                existing.bedtime = session.startTime
                            }
                            if (session.endTime.isAfter(existing.wake)) {
                                existing.wake = session.endTime
                            }
                            existing.durationMin += totalMinutes
                            existing.deepMin += (deepSec / 60.0).roundToInt()
                            existing.lightMin += (lightSec / 60.0).roundToInt()
                            existing.remMin += (remSec / 60.0).roundToInt()
                            existing.awakeMin += (awakeSec / 60.0).roundToInt()
                            existing.hasStages = existing.hasStages || stages.isNotEmpty()
                        }
                    }

                    for ((dateKey, acc) in sleepByDate) {
                        val obj = JSObject()
                        obj.put("dateKey", dateKey)
                        obj.put("bedtimeAt", acc.bedtime.atZone(zoneId).toOffsetDateTime().toString())
                        obj.put("wakeAt", acc.wake.atZone(zoneId).toOffsetDateTime().toString())
                        obj.put("durationMinutes", acc.durationMin)
                        if (acc.hasStages) {
                            obj.put("deepMinutes", acc.deepMin)
                            obj.put("lightMinutes", acc.lightMin)
                            obj.put("remMinutes", acc.remMin)
                            obj.put("awakeMinutes", acc.awakeMin)
                        }
                        obj.put("sourceProviderId", "healthConnect")
                        sleepArray.put(obj)
                    }
                }

                val payload = JSObject()
                payload.put("workouts", workoutsArray)
                payload.put("daily", dailyArray)
                payload.put("sleep", sleepArray)
                payload.put("stress", JSArray())
                call.resolve(payload)
            } catch (ex: Exception) {
                call.reject("Failed to read Health Connect data: ${ex.message}", ex)
            }
        }
    }

    private fun <T> sumOverlappingMetric(
        records: List<T>,
        sessionStart: Instant,
        sessionEnd: Instant,
        preferredOrigin: String,
        getStart: (T) -> Instant,
        getEnd: (T) -> Instant,
        getOrigin: (T) -> String,
        getValue: (T) -> Double,
    ): Double {
        val byOrigin = HashMap<String, Double>()
        for (record in records) {
            val recStart = getStart(record)
            val recEnd = getEnd(record)
            if (!recEnd.isAfter(sessionStart) || !recStart.isBefore(sessionEnd)) {
                continue
            }
            val recMs = Duration.between(recStart, recEnd).toMillis()
            val ratio = if (recMs <= 0L) {
                if (!recStart.isBefore(sessionStart) && !recStart.isAfter(sessionEnd)) 1.0 else 0.0
            } else {
                val overlapStart = if (recStart.isAfter(sessionStart)) recStart else sessionStart
                val overlapEnd = if (recEnd.isBefore(sessionEnd)) recEnd else sessionEnd
                val overlapMs = Duration.between(overlapStart, overlapEnd).toMillis().coerceAtLeast(0L)
                (overlapMs.toDouble() / recMs.toDouble()).coerceIn(0.0, 1.0)
            }
            if (ratio <= 0.0) continue
            val value = getValue(record)
            if (value <= 0.0) continue
            val origin = getOrigin(record)
            byOrigin[origin] = (byOrigin[origin] ?: 0.0) + value * ratio
        }
        if (byOrigin.isEmpty()) return 0.0
        return byOrigin[preferredOrigin] ?: byOrigin.values.maxOrNull() ?: 0.0
    }

    private suspend fun <T : androidx.health.connect.client.records.Record> readAllRecords(
        client: HealthConnectClient,
        recordType: kotlin.reflect.KClass<T>,
        timeRangeFilter: TimeRangeFilter,
    ): List<T> {
        val all = mutableListOf<T>()
        var pageToken: String? = null
        do {
            val response = client.readRecords(
                ReadRecordsRequest(
                    recordType = recordType,
                    timeRangeFilter = timeRangeFilter,
                    pageSize = 5000,
                    pageToken = pageToken,
                ),
            )
            all.addAll(response.records)
            pageToken = response.pageToken
        } while (pageToken != null)
        return all
    }

    private fun buildPermissionResult(granted: Set<String>): JSObject {
        val grantedArr = JSArray()
        for (perm in granted) {
            grantedArr.put(perm)
        }
        val allGranted = granted.containsAll(allReadPermissions)
        val hasCoreRead = coreReadPermissions.any { granted.contains(it) }
        val result = JSObject()
        result.put("granted", grantedArr)
        result.put("allGranted", allGranted)
        result.put("hasCoreRead", hasCoreRead)
        return result
    }

    private fun mapExerciseType(exerciseType: Int): String {
        return when (exerciseType) {
            ExerciseSessionRecord.EXERCISE_TYPE_WEIGHTLIFTING,
            ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING,
            ExerciseSessionRecord.EXERCISE_TYPE_CALISTHENICS,
            ExerciseSessionRecord.EXERCISE_TYPE_BOOT_CAMP -> "strength"

            ExerciseSessionRecord.EXERCISE_TYPE_RUNNING,
            ExerciseSessionRecord.EXERCISE_TYPE_RUNNING_TREADMILL -> "running"

            ExerciseSessionRecord.EXERCISE_TYPE_WALKING,
            ExerciseSessionRecord.EXERCISE_TYPE_HIKING -> "walking"

            ExerciseSessionRecord.EXERCISE_TYPE_BIKING,
            ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY -> "cycling"

            ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_OPEN_WATER,
            ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_POOL -> "swimming"

            ExerciseSessionRecord.EXERCISE_TYPE_YOGA,
            ExerciseSessionRecord.EXERCISE_TYPE_PILATES,
            ExerciseSessionRecord.EXERCISE_TYPE_STRETCHING -> "mobility"

            ExerciseSessionRecord.EXERCISE_TYPE_HIGH_INTENSITY_INTERVAL_TRAINING -> "hiit"
            else -> "other"
        }
    }
}
