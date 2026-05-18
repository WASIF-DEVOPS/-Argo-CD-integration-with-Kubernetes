'use client'

import { useEffect, useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import Loading from '@/app/components/Loading'
import { VideoPlayerDialog } from '@/app/components/VideoPlayerDialog'
import type { VideoContentItem, VideoData } from '@/app/lib/interface'

import SelectTopic from './_components/SelectTopic'
import SelectStyle from './_components/SelectStyle'
import SelectDuration from './_components/SelectDuration'

type FormData = {
  topic: string
  imageStyle: string
  duration: string
}

export default function CreateNew() {
  const [isLoading, setIsLoading] = useState(false)
  const [loadingMessage, setLoadingMessage] = useState(
    'Generating your video...',
  )
  const [progress, setProgress] = useState(0)
  const [formData, setFormData] = useState<FormData>({} as FormData)
  const [playVideo, setPlayVideo] = useState(false)
  const [videoData, setVideoData] = useState<VideoData>({
    videoContent: [],
    audioFileUrl: '',
    captions: [],
    images: [],
  })

  useEffect(() => {
    if (
      videoData.videoContent.length > 0 &&
      videoData.audioFileUrl &&
      videoData.captions.length > 0 &&
      videoData.images.length > 0
    ) {
      SaveVideoToDatabase(videoData)
    }
  }, [videoData])

  const onHandleInputChange = (fieldName: string, fieldValue: string) => {
    setFormData((prev: FormData) => ({
      ...prev,
      [fieldName]: fieldValue,
    }))
  }

  const onCreateSubmitHandler = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!formData.topic || !formData.imageStyle || !formData.duration) {
      toast.error('Please select a topic, image style, and duration.')
      return
    }

    await getVideoContent()
  }

  const getVideoContent = async () => {
    setIsLoading(true)
    setLoadingMessage('Generating video content...')
    setProgress(20)

    const prompt = `Generate a video script for a ${formData.duration} second video about '${formData.topic}'. The script should be a JSON array, where each object has 'ContextText' (the spoken dialogue) and 'ImagePrompt' (an image generation prompt in ${formData.imageStyle} style). Provide only the JSON array.`

    try {
      const resp = await axios.post(
        `${process.env.NEXT_PUBLIC_API_URL}/generate-content`,
        {
          input: prompt,
        },
      )

      let videoContent: VideoContentItem[] = []
      if (typeof resp.data === 'string') {
        try {
          const parsedData = JSON.parse(resp.data)
          if (Array.isArray(parsedData) && parsedData.every((item: VideoContentItem) => 'contextText' in item && 'imagePrompt' in item)) {
            videoContent = parsedData
          } else {
            console.error('Parsed data is not in the expected VideoContentItem[] format:', parsedData)
            throw new Error('Invalid data format from content generation')
          }
        } catch (jsonError) {
          console.error('Failed to parse JSON from content generation:', resp.data, jsonError)
          throw new Error('Malformed JSON response from content generation')
        }
      } else if (Array.isArray(resp.data) && resp.data.every((item: VideoContentItem) => 'contextText' in item && 'imagePrompt' in item)) {
        videoContent = resp.data
      } else {
        console.error('Unexpected data format from content generation:', resp.data)
        throw new Error('Unexpected data format from content generation')
      }

      if (videoContent.length > 0) {
        setVideoData((prev: VideoData) => {
          return {
            ...prev,
            videoContent: videoContent,
          }
        })
        await GenerateAudioFile(videoContent)
      } else {
        throw new Error('No video content generated.')
      }
    } catch (error) {
      console.error('Error generating video content:', error)
      setIsLoading(false)
      setLoadingMessage('Failed to generate video content. Please try again.')
    }
  }

  const GenerateAudioFile = async (videoContentData: VideoContentItem[]) => {
    setLoadingMessage('Generating audio file...')
    setProgress(50)
    let script = ''
    videoContentData.forEach((item) => {
      script = script + item.contextText + ''
    })
    const resp = await axios.post(
      `${process.env.NEXT_PUBLIC_API_URL}/generate-audio`,
      {
        input: script,
      },
    )
    if (resp.data) {
      setVideoData((prev: VideoData) => {
        return {
          ...prev,
          audioFileUrl: resp.data,
        }
      })
      await GenerateCaptions(resp.data, videoContentData)
    }
  }

  const GenerateCaptions = async (
    fileUrl: string,
    videoContentData: VideoContentItem[],
  ) => {
    setLoadingMessage('Generating captions...')
    setProgress(75)
    const resp = await axios.post(
      `${process.env.NEXT_PUBLIC_API_URL}/generate-captions`,
      {
        fileUrl,
      },
    )
    if (resp.data) {
      setVideoData((prev: VideoData) => {
        return {
          ...prev,
          captions: resp.data,
        }
      })
      await GenerateImage(videoContentData)
    }
  }

  const SaveVideoToDatabase = async (videoData: VideoData) => {
    try {
      await axios.post(`${process.env.NEXT_PUBLIC_API_URL}/save-video`, {
        videoContent: videoData.videoContent,
        captions: videoData.captions,
        images: videoData.images,
        audioFileUrl: videoData.audioFileUrl,
      })
    } catch (error) {
      console.error('Error saving video:', error)
    }
  }

  const GenerateImage = async (videoContent: VideoContentItem[]) => {
    setLoadingMessage(
      'Generating images... This part can take a minute or two.',
    )
    setProgress(90)
    const responseImages: string[] = []
    for (const item of videoContent) {
      try {
        const resp = await axios.post(
          `${process.env.NEXT_PUBLIC_API_URL}/generate-image`,
          {
            prompt: item.imagePrompt,
          },
        )
        responseImages.push(resp.data)
      } catch (e) {
        console.log('Error:' + e)
      }
    }
    setVideoData((prev: VideoData) => {
      return {
        ...prev,
        images: responseImages,
      }
    })
    setProgress(100)
    setIsLoading(false)
    setPlayVideo(true)
  }

  return (
    <div className='container mx-auto px-4 py-8'>
      <Card className='mx-auto max-w-full'>
        <CardHeader>
          <CardTitle className='text-center text-2xl font-bold'>
            Create New Short Video
          </CardTitle>
        </CardHeader>
        <form onSubmit={onCreateSubmitHandler}>
          <CardContent className='space-y-4'>
            <SelectTopic onUserSelect={onHandleInputChange} />
            <SelectStyle onUserSelect={onHandleInputChange} />
            <SelectDuration onUserSelect={onHandleInputChange} />
          </CardContent>
          <CardFooter>
            <Button type='submit' className='w-full'>
              Generate
            </Button>
          </CardFooter>
        </form>
      </Card>
      <Loading
        loading={isLoading}
        progress={progress}
        message={loadingMessage}
      />
      <VideoPlayerDialog
        isOpen={playVideo}
        onClose={() => setPlayVideo(false)}
        video={videoData}
      />
    </div>
  )
}
